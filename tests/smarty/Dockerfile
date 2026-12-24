FROM composer:2 AS dependencies
WORKDIR /app
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-interaction --no-progress

FROM php:8.4-cli-alpine
WORKDIR /app
COPY --from=dependencies /app/vendor ./vendor
COPY render.php ./
USER nobody
ENTRYPOINT ["php", "/app/render.php"]
