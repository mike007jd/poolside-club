# Texture report: poolside-club

41 textures. Package sizes are zip (deflate -9) estimates; GPU is level 0 plus mips, main file only.

- Package, all these textures: 4.88 MB after (fallback files 0.85 MB of that)
- First package: 4.88 MB (budget 4 MB)
- GPU memory if all are resident: 5.32 MB after (budget 40 MB)
- **Over budget:** first-package textures 4.88 MB > budget 4 MB

| texture | kind | source | shipped | why this size | format | ssim / worst tile / colour | pkg before | pkg after | GPU MB before | GPU MB after |
|---|---|---|---|---|---|---|---|---|---|---|
| wave | data | 1024x1024 | 512x512 | size set in config | astc 6x6 + webp q90 (half size) | 0.989 / 0.984 / 1.000 |  | 173 KB |  | 0.15 |
| pores | data | 512x512 | 256x256 | size set in config | astc 4x4 + webp q90 (half size) | 0.966 / 0.956 / 1.000 ⚠ no block size passed; shipped 4x4 |  | 86 KB |  | 0.08 |
| dermis | color | 1024x2048 | 512x1024 | size set in config | astc 8x8 + webp q86 (half size) | 0.980 / 0.954 / 0.967 |  | 197 KB |  | 0.17 |
| finish | data | 384x384 | 384x384 | size set in config | astc 6x6 + webp q90 (half size) | 0.988 / 0.980 / 1.000 |  | 77 KB |  | 0.08 |
| spruce | data | 1024x1024 | 256x256 | size set in config | astc 6x6 + webp q90 (half size) | 0.992 / 0.978 / 1.000 |  | 24 KB |  | 0.04 |
| summits | sky | 3840x512 | 3840x512 | size set in config | astc 12x12 + webp q68 (half size) | 0.992 / 0.970 / 0.989 |  | 279 KB |  | 0.28 |
| seafan | data | 640x576 | 512x460 | size set in config | astc 10x10 + webp q57 (half size) | 0.996 / 0.989 / 1.000 |  | 31 KB |  | 0.05 |
| whale | data | 768x416 | 512x276 | size set in config | astc 8x8 + webp q76 (half size) | 0.995 / 0.992 / 1.000 |  | 50 KB |  | 0.04 |
| light_rain | light | 1024x1024 | 1024x1024 | size set in config | astc 10x10, no mips + webp q90 (half size) | 0.992 / 0.974 / 0.994 |  | 174 KB |  | 0.16 |
| light_aurora | light | 640x640 | 640x640 | size set in config | astc 12x12, no mips + webp q55 (half size) | 0.994 / 0.979 / 0.995 |  | 35 KB |  | 0.04 |
| light_baths | light | 1024x1024 | 1024x1024 | size set in config | astc 12x12, no mips + webp q55 (half size) | 0.995 / 0.981 / 0.995 |  | 76 KB |  | 0.11 |
| light_canyon | light | 768x768 | 768x768 | size set in config | astc 12x12, no mips + webp q55 (half size) | 0.995 / 0.985 / 0.996 |  | 42 KB |  | 0.06 |
| light_reef | light | 640x640 | 640x640 | size set in config | astc 12x12, no mips + webp q55 (half size) | 0.993 / 0.981 / 0.995 |  | 37 KB |  | 0.04 |
| light_station | light | 768x768 | 768x768 | size set in config | astc 12x12, no mips + webp q55 (half size) | 0.992 / 0.979 / 0.993 |  | 57 KB |  | 0.06 |
| light_sunset | light | 1024x1024 | 1024x1024 | size set in config | astc 12x12, no mips + webp q55 (half size) | 0.995 / 0.981 / 0.995 |  | 84 KB |  | 0.11 |
| court | light | 2048x2048 | 1024x1024 | size set in config | astc 12x12, no mips + webp q69 (half size) | 0.993 / 0.981 / 0.991 |  | 92 KB |  | 0.11 |
| loggia | light | 2048x2048 | 1024x1024 | size set in config | astc 10x10, no mips + webp q62 (half size) | 0.994 / 0.987 / 0.992 |  | 127 KB |  | 0.16 |
| vault | light | 2048x2048 | 1024x1024 | size set in config | astc 8x8, no mips + webp q61 (half size) | 0.998 / 0.993 / 0.993 |  | 194 KB |  | 0.25 |
| bay | sky | 4096x1024 | 2048x512 | size set in config | astc 12x12 + webp q55 (half size) | 0.997 / 0.991 / 0.997 |  | 89 KB |  | 0.15 |
| grove | sky | 4096x1024 | 2048x512 | size set in config | astc 10x10 + webp q55 (half size) | 0.999 / 0.976 / 0.998 |  | 17 KB |  | 0.21 |
| tradecloud | sky | 1728x576 | 1728x576 | size set in config | astc 12x12, no mips + webp q55 (half size) | 0.993 / 0.978 / 0.992 |  | 92 KB |  | 0.11 |
| lido | sky | 1536x512 | 1536x512 | size set in config | astc 10x10 + webp q67 (half size) | 0.992 / 0.976 / 0.983 |  | 145 KB |  | 0.16 |
| pelagic | sky | 1280x427 | 1280x428 | size set in config | astc 6x6 + webp q79 (half size) | 0.995 / 0.979 / 0.986 |  | 334 KB |  | 0.31 |
| marble_01 | color | 512x512 | 512x512 | size set in config | astc 12x12 + webp q76 (half size) | 0.992 / 0.970 / 0.990 |  | 33 KB |  | 0.04 |
| teak_veneer | color | 512x512 | 512x512 | size set in config | astc 12x12 + webp q81 (half size) | 0.985 / 0.975 / 0.988 |  | 37 KB |  | 0.04 |
| gneiss | color | 640x640 | 512x512 | size set in config | astc 5x5 + webp q84 (half size) | 0.978 / 0.968 / 0.979 |  | 243 KB |  | 0.21 |
| headstone | color | 768x768 | 512x512 | size set in config | astc 5x5 + webp q87 (half size) | 0.998 / 0.998 / 0.964 |  | 243 KB |  | 0.21 |
| mineral | color | 640x640 | 512x512 | size set in config | astc 6x6 + webp q63 (half size) | 0.985 / 0.965 / 0.981 |  | 172 KB |  | 0.15 |
| plaster | color | 704x704 | 512x512 | size set in config | astc 8x8 + webp q85 (half size) | 0.985 / 0.970 / 0.964 |  | 103 KB |  | 0.08 |
| strata | color | 832x832 | 512x512 | size set in config | astc 5x5 + webp q78 (half size) | 0.981 / 0.972 / 0.985 |  | 238 KB |  | 0.21 |
| inkstone | color | 960x960 | 960x960 | size set in config | astc 8x8 + webp q78 (half size) | 0.990 / 0.981 / 0.979 |  | 328 KB |  | 0.29 |
| palazzo | color | 1008x1008 | 1008x1008 | size set in config | astc 8x8 + webp q83 (half size) | 0.992 / 0.982 / 0.974 |  | 382 KB |  | 0.32 |
| cabins | color | 640x480 | 384x288 | size set in config | astc 10x10 + webp q77 (half size) | 0.985 / 0.976 / 0.967 |  | 29 KB |  | 0.02 |
| koi | color | 512x256 | 256x128 | size set in config | astc 6x6 + webp q85 (half size) | 0.990 / 0.982 / 0.962 |  | 23 KB |  | 0.02 |
| islets | color | 1792x768 | 1792x768 | size set in config | astc 8x8 + webp q74 (half size) | 0.993 / 0.974 / 0.968 |  | 326 KB |  | 0.44 |
| yachts | color | 512x320 | 512x320 | size set in config | astc 6x6 + webp q70 (half size) | 0.997 / 0.991 / 0.973 |  | 64 KB |  | 0.09 |
| acer | color | 544x544 | 256x256 | size set in config | astc 6x6 + webp q90 (half size) | 0.999 / 0.998 / 0.987 |  | 30 KB |  | 0.04 |
| canopy | color | 480x480 | 256x256 | size set in config | astc 8x8 + webp q90 (half size) | 0.995 / 0.990 / 0.979 |  | 22 KB |  | 0.02 |
| fern | color | 560x187 | 256x84 | size set in config | astc 6x6 + webp q90 (half size) | 0.998 / 0.997 / 0.965 |  | 13 KB |  | 0.01 |
| sprig | color | 384x576 | 192x288 | size set in config | astc 4x4 + webp q90 (half size) | 0.999 / 0.997 / 0.984 |  | 53 KB |  | 0.07 |
| pinna | color | 1376x459 | 1024x340 | size set in config | astc 8x8 + webp q90 (half size) | 0.994 / 0.982 / 0.973 |  | 146 KB |  | 0.11 |
