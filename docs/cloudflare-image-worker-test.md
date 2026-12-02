
curl -X POST https://ikeen-image-worker.<your-subdomain>.workers.dev \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_SECRET" \
  -d '{"prompt": "Minimalist watercolor illustration of a mountain notebook at sunrise"}' \
  --output cover.jpg
