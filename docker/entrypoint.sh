#!/bin/sh
set -e
php /opt/di/render-config.php
exec "$@"
