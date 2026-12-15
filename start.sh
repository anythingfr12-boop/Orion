#!/bin/bash
set -o allexport
source .env.example
set +o allexport

echo "Deploying slash commands..."
node handlers/deploySlash.js

echo "Starting bot..."
node index.js
