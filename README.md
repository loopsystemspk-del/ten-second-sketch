# Ten Second Sketch

Daily 10-second AI drawing game by **Loop Tech.**

- **7 daily prompts** (resets daily at `00:00 UTC`), seeded for 35+ days starting Dec 30, 2026.
- **In-browser open-vocabulary CLIP AI** (`Xenova/clip-vit-base-patch32`, quantized `q8` vision encoder ~89 MB, cached in browser Cache API; daily text embeddings precomputed at build time ~42 KB/day).
- **100% free hosting**: Render static site + isolated `tss` schema & `tss-api` Edge Function on Loop Tech.'s non-POS Supabase project.
- **Private J.A.R.V.I.S. Command HUD**: `/admin/` (noindex, password-protected, rate-limited).
