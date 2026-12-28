# Texture report: poolside-club

41 textures. Package sizes are zip (deflate -9 for KTX2, stored for WebP) estimates; GPU is level 0 plus mips, main file only.

- Package, all these textures: 3.29 MB after (fallback files 0.57 MB of that)
- First package: 3.29 MB (budget 4 MB)
- GPU memory if all are resident: 3.84 MB after (budget 40 MB)

| texture | kind | source | shipped | why this size | format | ssim / worst tile / colour | pkg before | pkg after | GPU MB before | GPU MB after |
|---|---|---|---|---|---|---|---|---|---|---|
| wave | data | 1024x1024 | 512x512 | size set in config | astc 6x6 + webp q76 (half size) | 0.971 / 0.958 / 1.000 ⚠ forced 6x6 |  | 165 KB |  | 0.15 |
| pores | data | 512x512 | 256x256 | size set in config | astc 6x6 + webp q76 (half size) | 0.754 / 0.717 / 1.000 ⚠ forced 6x6 |  | 41 KB |  | 0.04 |
| dermis | color | 1024x2048 | 256x512 | size set in config | astc 8x8 + webp q74 (half size) | 0.934 / 0.894 / 0.876 ⚠ forced 8x8 |  | 47 KB |  | 0.04 |
| finish | data | 384x384 | 384x384 | size set in config | astc 6x6 + webp q76 (half size) | 0.968 / 0.961 / 1.000 ⚠ forced 6x6 |  | 72 KB |  | 0.08 |
| spruce | data | 1024x1024 | 256x256 | size set in config | astc 6x6 + webp q76 (half size) | 0.983 / 0.962 / 1.000 |  | 23 KB |  | 0.04 |
| summits | sky | 3840x512 | 2048x512 | size set in config | astc 12x12 + webp q70 (half size) | 0.952 / 0.850 / 1.000 ⚠ forced 12x12 |  | 159 KB |  | 0.15 |
| seafan | data | 640x576 | 512x460 | size set in config | astc 10x10 + webp q55 (half size) | 0.982 / 0.955 / 1.000 ⚠ forced 10x10 |  | 32 KB |  | 0.05 |
| whale | data | 768x416 | 512x276 | size set in config | astc 8x8 + webp q74 (half size) | 0.967 / 0.950 / 1.000 ⚠ forced 8x8 |  | 50 KB |  | 0.05 |
| light_rain | light | 1024x1024 | 1024x1024 | size set in config | astc 10x10, no mips + webp q70 (half size) | 0.948 / 0.803 / 1.000 ⚠ forced 10x10 |  | 142 KB |  | 0.16 |
| light_sunset | light | 1024x1024 | 1024x1024 | size set in config | astc 12x12, no mips + webp q55 (half size) | 0.977 / 0.907 / 1.000 ⚠ forced 12x12 |  | 86 KB |  | 0.11 |
| light_baths | light | 1024x1024 | 1024x1024 | size set in config | astc 12x12, no mips + webp q55 (half size) | 0.970 / 0.900 / 1.000 ⚠ forced 12x12 |  | 78 KB |  | 0.11 |
| light_station | light | 768x768 | 768x768 | size set in config | astc 12x12, no mips + webp q55 (half size) | 0.966 / 0.918 / 1.000 ⚠ forced 12x12 |  | 58 KB |  | 0.06 |
| light_aurora | light | 640x640 | 640x640 | size set in config | astc 12x12, no mips + webp q65 (half size) | 0.972 / 0.918 / 1.000 ⚠ forced 12x12 |  | 37 KB |  | 0.04 |
| light_canyon | light | 768x768 | 768x768 | size set in config | astc 12x12, no mips + webp q55 (half size) | 0.977 / 0.920 / 1.000 ⚠ forced 12x12 |  | 42 KB |  | 0.06 |
| light_reef | light | 640x640 | 640x640 | size set in config | astc 12x12, no mips + webp q55 (half size) | 0.968 / 0.899 / 1.000 ⚠ forced 12x12 |  | 38 KB |  | 0.04 |
| loggia | light | 2048x2048 | 1024x1024 | size set in config | astc 10x10, no mips + webp q66 (half size) | 0.985 / 0.956 / 0.984 ⚠ forced 10x10 |  | 128 KB |  | 0.16 |
| court | light | 2048x2048 | 1024x1024 | size set in config | astc 12x12, no mips + webp q68 (half size) | 0.979 / 0.949 / 0.990 ⚠ forced 12x12 |  | 92 KB |  | 0.11 |
| vault | light | 2048x2048 | 1024x1024 | size set in config | astc 10x10, no mips + webp q70 (half size) | 0.984 / 0.964 / 0.980 ⚠ forced 10x10 |  | 138 KB |  | 0.16 |
| bay | sky | 4096x1024 | 2048x512 | size set in config | astc 12x12 + webp q55 (half size) | 0.995 / 0.978 / 0.997 |  | 88 KB |  | 0.15 |
| grove | sky | 4096x1024 | 2048x512 | size set in config | astc 10x10 + webp q55 (half size) | 0.997 / 0.895 / 0.997 ⚠ forced 10x10 |  | 16 KB |  | 0.22 |
| tradecloud | sky | 1728x576 | 1728x576 | size set in config | astc 12x12, no mips + webp q68 (half size) | 0.984 / 0.942 / 0.987 ⚠ forced 12x12 |  | 93 KB |  | 0.11 |
| lido | sky | 1536x512 | 1536x512 | size set in config | astc 10x10 + webp q70 (half size) | 0.980 / 0.914 / 0.980 ⚠ below floor at 10x10 |  | 145 KB |  | 0.16 |
| pelagic | sky | 1280x427 | 1280x428 | size set in config | astc 10x10 + webp q72 (half size) | 0.952 / 0.812 / 0.930 ⚠ forced 10x10 |  | 133 KB |  | 0.11 |
| marble_01 | color | 512x512 | 512x512 | size set in config | astc 12x12 + webp q65 (half size) | 0.985 / 0.959 / 0.976 |  | 33 KB |  | 0.04 |
| teak_veneer | color | 512x512 | 512x512 | size set in config | astc 12x12 + webp q74 (half size) | 0.967 / 0.952 / 0.977 |  | 36 KB |  | 0.04 |
| strata | color | 832x832 | 512x512 | size set in config | astc 8x8 + webp q74 (half size) | 0.888 / 0.830 / 0.898 ⚠ forced 8x8 |  | 100 KB |  | 0.08 |
| gneiss | color | 640x640 | 512x512 | size set in config | astc 8x8 + webp q74 (half size) | 0.874 / 0.816 / 0.896 ⚠ forced 8x8 |  | 100 KB |  | 0.08 |
| headstone | color | 768x768 | 512x512 | size set in config | astc 8x8 + webp q74 (half size) | 0.965 / 0.959 / 0.928 ⚠ forced 8x8 |  | 103 KB |  | 0.08 |
| mineral | color | 640x640 | 512x512 | size set in config | astc 8x8 + webp q72 (half size) | 0.922 / 0.859 / 0.905 ⚠ forced 8x8 |  | 105 KB |  | 0.08 |
| plaster | color | 704x704 | 512x512 | size set in config | astc 8x8 + webp q74 (half size) | 0.928 / 0.884 / 0.941 ⚠ forced 8x8 |  | 96 KB |  | 0.08 |
| palazzo | color | 1008x1008 | 768x768 | size set in config | astc 8x8 + webp q74 (half size) | 0.967 / 0.928 / 0.949 ⚠ forced 8x8 |  | 212 KB |  | 0.19 |
| inkstone | color | 960x960 | 768x768 | size set in config | astc 8x8 + webp q74 (half size) | 0.961 / 0.931 / 0.973 |  | 207 KB |  | 0.19 |
| cabins | color | 640x480 | 384x288 | size set in config | astc 10x10 + webp q74 (half size) | 0.948 / 0.926 / 0.953 ⚠ forced 10x10 |  | 29 KB |  | 0.02 |
| koi | color | 512x256 | 256x128 | size set in config | astc 6x6 + webp q76 (half size) | 0.970 / 0.958 / 0.945 ⚠ below floor at 6x6 |  | 22 KB |  | 0.02 |
| islets | color | 1792x768 | 1280x548 | size set in config | astc 8x8 + webp q60 (half size) | 0.971 / 0.921 / 0.951 ⚠ forced 8x8 |  | 168 KB |  | 0.23 |
| yachts | color | 512x320 | 512x320 | size set in config | astc 6x6 + webp q68 (half size) | 0.987 / 0.955 / 0.961 |  | 60 KB |  | 0.09 |
| acer | color | 544x544 | 256x256 | size set in config | astc 6x6 + webp q74 (half size) | 0.964 / 0.926 / 0.894 ⚠ below floor at 6x6 |  | 27 KB |  | 0.04 |
| canopy | color | 480x480 | 256x256 | size set in config | astc 8x8 + webp q74 (half size) | 0.923 / 0.846 / 0.909 ⚠ forced 8x8 |  | 18 KB |  | 0.02 |
| fern | color | 560x187 | 256x84 | size set in config | astc 6x6 + webp q74 (half size) | 0.930 / 0.895 / 0.802 ⚠ below floor at 6x6 |  | 12 KB |  | 0.01 |
| sprig | color | 384x576 | 192x288 | size set in config | astc 6x6 + webp q74 (half size) | 0.952 / 0.915 / 0.886 ⚠ forced 6x6 |  | 26 KB |  | 0.03 |
| pinna | color | 1376x459 | 1024x340 | size set in config | astc 8x8 + webp q74 (half size) | 0.914 / 0.838 / 0.853 ⚠ forced 8x8 |  | 111 KB |  | 0.11 |
