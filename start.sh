#!/bin/sh
set -eu

if [ -f backend/package.json ]; then
  cd backend
fi

exec npm start
