import html
import json
import logging
import re
from urllib.request import urlopen
from xml.sax.saxutils import escape as xml_escape
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.core.cache import cache
from django.db import connection
from django.http import HttpResponse
from django.urls import include, path
from django.views import View
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.analytics import urls as analytics_urls
from apps.catalog import urls as catalog_urls
from apps.delivery import urls as delivery_urls
from apps.orders import urls as orders_urls
from apps.promotions import urls as promotions_urls
from apps.stores import urls as stores_urls

logger = logging.getLogger(__name__)


class RobotsTxtView(View):
    def get(self, request):
        base_url = request.build_absolute_uri("/").rstrip("/")
        lines = [
            "User-agent: *",
            "Allow: /",
            "Disallow: /admin/",
            "Disallow: /merchant/",
            "Disallow: /delivery/",
            "Disallow: /api/",
            "Disallow: /django-admin/",
            f"Sitemap: {base_url}/sitemap.xml",
        ]
        return HttpResponse("\n".join(lines) + "\n", content_type="text/plain; charset=utf-8")


class SitemapXmlView(View):
    def get(self, request):
        from apps.stores.models import Store

        base_url = request.build_absolute_uri("/").rstrip("/")
        urls = [
            {"loc": f"{base_url}/", "changefreq": "daily", "priority": "1.0", "lastmod": ""},
            {"loc": f"{base_url}/stores", "changefreq": "hourly", "priority": "0.9", "lastmod": ""},
        ]

        approved_stores = Store.objects.filter(
            approval_status="approved", is_active=True
        ).only("id", "updated_at")
        for store in approved_stores:
            lastmod = store.updated_at.date().isoformat() if store.updated_at else ""
            urls.append(
                {
                    "loc": f"{base_url}/stores/{store.id}",
                    "changefreq": "daily",
                    "priority": "0.85",
                    "lastmod": lastmod,
                }
            )

        items_xml = []
        for entry in urls:
            lastmod_tag = f"<lastmod>{xml_escape(entry['lastmod'])}</lastmod>" if entry["lastmod"] else ""
            items_xml.append(
                f"  <url>"
                f"<loc>{xml_escape(entry['loc'])}</loc>"
                f"{lastmod_tag}"
                f"<changefreq>{entry['changefreq']}</changefreq>"
                f"<priority>{entry['priority']}</priority>"
                f"</url>"
            )

        xml = (
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
            + "\n".join(items_xml)
            + "\n</urlset>\n"
        )
        return HttpResponse(xml, content_type="application/xml; charset=utf-8")


class StoreMetaHtmlView(View):
    """Injects dynamic store SEO & OpenGraph tags into the SPA index.html."""

    def _get_base_html(self) -> str:
        cached = cache.get("gowar_spa_index_html_v1")
        if cached:
            return cached
        try:
            with urlopen("http://frontend/index.html", timeout=1.5) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
                if "<title>" in raw:
                    cache.set("gowar_spa_index_html_v1", raw, 30)
                return raw
        except Exception:
            logger.warning("Could not fetch frontend index.html for meta injection")
            return ""

    def get(self, request, store_id):
        from apps.stores.models import Store

        raw_html = self._get_base_html()
        if not raw_html:
            return HttpResponse(status=503)

        store = Store.objects.filter(
            id=store_id, approval_status="approved", is_active=True
        ).first()
        if not store:
            return HttpResponse(raw_html, content_type="text/html; charset=utf-8")

        base_url = request.build_absolute_uri("/").rstrip("/")
        store_url = f"{base_url}/stores/{store.id}"
        title = f"{store.name} | اطلب أونلاين من جوار (Gowar)"
        address_part = f" ({store.address})" if store.address else ""
        description = (
            f"اطلب كل احتياجاتك من {store.name}{address_part} عبر جوار. "
            "تصفح المنتجات والأسعار واطلب توصيل سريع لباب بيتك."
        )

        raw_image = ""
        if store.cover_image:
            raw_image = store.cover_image.url
        elif store.cover_image_url:
            raw_image = store.cover_image_url
        elif store.logo:
            raw_image = store.logo.url
        elif store.logo_url:
            raw_image = store.logo_url

        if raw_image:
            image_url = (
                raw_image
                if raw_image.startswith("http")
                else f"{base_url}{'' if raw_image.startswith('/') else '/'}{raw_image}"
            )
        else:
            image_url = f"{base_url}/pwa-512x512.png"

        esc_title = html.escape(title, quote=True)
        esc_desc = html.escape(description, quote=True)
        esc_url = html.escape(store_url, quote=True)
        esc_img = html.escape(image_url, quote=True)

        rendered = re.sub(
            r"<title>.*?</title>",
            f"<title>{esc_title}</title>",
            raw_html,
            count=1,
            flags=re.DOTALL,
        )
        rendered = re.sub(
            r'<meta\s+name="description"[^>]*>',
            f'<meta name="description" content="{esc_desc}" />',
            rendered,
            count=1,
            flags=re.DOTALL,
        )
        rendered = re.sub(
            r'<link\s+rel="canonical"[^>]*>',
            f'<link rel="canonical" href="{esc_url}" />',
            rendered,
            count=1,
        )
        for prop, val in [
            ("og:title", esc_title),
            ("og:description", esc_desc),
            ("og:url", esc_url),
            ("og:image", esc_img),
        ]:
            rendered = re.sub(
                rf'<meta\s+property="{re.escape(prop)}"[^>]*>',
                f'<meta property="{prop}" content="{val}" />',
                rendered,
                count=1,
                flags=re.DOTALL,
            )
        for name, val in [
            ("twitter:title", esc_title),
            ("twitter:description", esc_desc),
            ("twitter:image", esc_img),
        ]:
            rendered = re.sub(
                rf'<meta\s+name="{re.escape(name)}"[^>]*>',
                f'<meta name="{name}" content="{val}" />',
                rendered,
                count=1,
                flags=re.DOTALL,
            )

        schema = {
            "@context": "https://schema.org",
            "@type": "GroceryStore",
            "name": store.name,
            "alternateName": store.name_en or store.name,
            "description": store.description or description,
            "url": store_url,
            "image": image_url,
            "address": {
                "@type": "PostalAddress",
                "streetAddress": store.address or store.address_en or "",
                "addressCountry": "EG",
            },
        }
        if store.latitude is not None and store.longitude is not None:
            schema["geo"] = {
                "@type": "GeoCoordinates",
                "latitude": float(store.latitude),
                "longitude": float(store.longitude),
            }
        if store.review_count:
            schema["aggregateRating"] = {
                "@type": "AggregateRating",
                "ratingValue": float(store.rating),
                "reviewCount": int(store.review_count),
            }

        json_ld = json.dumps(schema, ensure_ascii=False).replace("</", "<\\/")
        schema_tag = f'<script type="application/ld+json" id="gowar-store-ssr-jsonld">{json_ld}</script>\n</head>'
        rendered = rendered.replace("</head>", schema_tag, 1)

        return HttpResponse(rendered, content_type="text/html; charset=utf-8")


class HealthCheckView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []
    throttle_classes = []

    def get(self, request):
        checks = {"database": "error", "postgis": "error"}
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                checks["database"] = "ok"
                cursor.execute("SELECT PostGIS_Version()")
                row = cursor.fetchone()
                if row and row[0]:
                    checks["postgis"] = "ok"
        except Exception:
            logger.exception("Health check failed")
            return Response(
                {"status": "unhealthy", "service": "gowar-backend", "checks": checks},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        if checks["database"] != "ok" or checks["postgis"] != "ok":
            return Response(
                {"status": "unhealthy", "service": "gowar-backend", "checks": checks},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return Response(
            {"status": "ok", "service": "gowar-backend", "checks": checks},
            status=status.HTTP_200_OK,
        )


api_v1_patterns = [
    path("auth/", include("apps.accounts.urls")),
    path("locations/", include("apps.locations.urls")),
    path("stores/", include(stores_urls.public_urlpatterns)),
    path("catalog/", include(catalog_urls.public_urlpatterns)),
    path("promotions/", include(promotions_urls.public_urlpatterns)),
    path("cart/", include("apps.cart.urls")),
    path("orders/", include(orders_urls.customer_urlpatterns)),
    path("payments/", include("apps.payments.urls")),
    path("reviews/", include("apps.reviews.urls")),
    path("notifications/", include("apps.notifications.urls")),
    path(
        "merchant/",
        include(
            stores_urls.merchant_urlpatterns
            + catalog_urls.merchant_urlpatterns
            + orders_urls.merchant_urlpatterns
            + analytics_urls.merchant_urlpatterns
            + delivery_urls.merchant_urlpatterns
            + [path("", include("apps.inventory.urls"))]
        ),
    ),
    path("admin/", include(analytics_urls.admin_urlpatterns + promotions_urls.admin_urlpatterns)),
    path("delivery/", include(orders_urls.delivery_urlpatterns + delivery_urls.delivery_urlpatterns)),
]

urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("health/", HealthCheckView.as_view(), name="health-check"),
    path("robots.txt", RobotsTxtView.as_view(), name="robots-txt"),
    path("sitemap.xml", SitemapXmlView.as_view(), name="sitemap-xml"),
    path("stores/<uuid:store_id>", StoreMetaHtmlView.as_view(), name="store-seo-html"),
    path("stores/<uuid:store_id>/", StoreMetaHtmlView.as_view(), name="store-seo-html-slash"),
    path("api/v1/", include(api_v1_patterns)),
]

if settings.DEBUG or getattr(settings, "GOWAR_ENABLE_API_DOCS", False):
    urlpatterns += [
        path("api/schema/", SpectacularAPIView.as_view(), name="api-schema"),
        path(
            "api/docs/",
            SpectacularSwaggerView.as_view(url_name="api-schema"),
            name="swagger-ui",
        ),
        path(
            "api/redoc/",
            SpectacularRedocView.as_view(url_name="api-schema"),
            name="redoc",
        ),
    ]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
