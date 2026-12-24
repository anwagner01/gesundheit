FROM php:8.4-apache
RUN docker-php-ext-install pdo_mysql && mkdir /var/www/data && chown www-data:www-data /var/www/data
COPY public/ /var/www/html/
VOLUME /var/www/data
