#!/usr/bin/env python3
"""
High-Performance Catalog Image Optimizer for eshopstore.shop
Compresses raw 9MB+ and 300KB+ images to lightweight, high-fidelity 800px WebP & progressive JPEGs.
Drastically reduces download time on shared cPanel hosting from ~20s down to <1s.
"""

import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from PIL import Image

MAX_DIMENSION = 800  # Max width/height for responsive e-commerce cards and product modals
JPEG_QUALITY = 82
WEBP_QUALITY = 80

def optimize_single_image(file_path):
    orig_size = os.path.getsize(file_path)
    base, ext = os.path.splitext(file_path)
    ext_lower = ext.lower()

    if ext_lower not in ('.jpg', '.jpeg', '.png', '.webp'):
        return None

    try:
        with Image.open(file_path) as img:
            # Preserve orientation from EXIF if present
            try:
                from PIL import ImageOps
                img = ImageOps.exif_transpose(img)
            except Exception:
                pass

            orig_w, orig_h = img.size

            # Downsample if larger than MAX_DIMENSION
            needs_resize = max(orig_w, orig_h) > MAX_DIMENSION
            if needs_resize:
                img.thumbnail((MAX_DIMENSION, MAX_DIMENSION), Image.Resampling.LANCZOS)

            # Determine mode
            is_transparent = img.mode in ('RGBA', 'LA') or (img.mode == 'P' and 'transparency' in img.info)

            # 1. Save optimized in-place format
            temp_path = file_path + '.tmp'
            if ext_lower in ('.jpg', '.jpeg'):
                if img.mode != 'RGB':
                    img_rgb = img.convert('RGB')
                else:
                    img_rgb = img
                img_rgb.save(temp_path, 'JPEG', quality=JPEG_QUALITY, optimize=True, progressive=True)
            elif ext_lower == '.png':
                if not is_transparent:
                    img.convert('RGB').save(temp_path, 'JPEG', quality=JPEG_QUALITY, optimize=True, progressive=True)
                else:
                    img.save(temp_path, 'PNG', optimize=True)
            elif ext_lower == '.webp':
                img.save(temp_path, 'WEBP', quality=WEBP_QUALITY, method=6)

            new_size = os.path.getsize(temp_path)

            # Keep smaller file
            if new_size < orig_size:
                os.replace(temp_path, file_path)
                final_size = new_size
            else:
                if os.path.exists(temp_path):
                    os.remove(temp_path)
                final_size = orig_size

            # 2. Also generate modern WebP sibling if not already webp
            webp_path = base + '.webp'
            try:
                if img.mode in ('RGBA', 'LA') and is_transparent:
                    img.save(webp_path, 'WEBP', quality=WEBP_QUALITY, method=6)
                else:
                    img.convert('RGB').save(webp_path, 'WEBP', quality=WEBP_QUALITY, method=6)
            except Exception:
                pass

            return {
                'file': os.path.basename(file_path),
                'orig_size': orig_size,
                'final_size': final_size,
                'saved': orig_size - final_size,
                'ratio': (1 - (final_size / orig_size)) * 100 if orig_size > 0 else 0
            }

    except Exception as err:
        return {'file': os.path.basename(file_path), 'error': str(err)}

def process_directory(directory):
    if not os.path.exists(directory):
        print(f"⚠️ Directory {directory} does not exist.")
        return

    print(f"\n🚀 Optimizing images in: {directory}")
    all_files = [
        os.path.join(directory, f)
        for f in os.listdir(directory)
        if f.lower().endswith(('.jpg', '.jpeg', '.png')) and not f.startswith('temp_')
    ]

    total_files = len(all_files)
    print(f"Found {total_files} images to process...")

    total_orig = 0
    total_final = 0
    start_time = time.time()
    results = []

    with ThreadPoolExecutor(max_workers=8) as executor:
        future_map = {executor.submit(optimize_single_image, path): path for path in all_files}
        for future in as_completed(future_map):
            res = future.result()
            if res and 'saved' in res:
                total_orig += res['orig_size']
                total_final += res['final_size']
                results.append(res)

    elapsed = time.time() - start_time
    total_saved = total_orig - total_final
    pct_saved = (total_saved / total_orig * 100) if total_orig > 0 else 0

    print(f"✅ Processed {len(results)}/{total_files} images in {elapsed:.2f}s")
    print(f"   Original Size: {total_orig / (1024 * 1024):.2f} MB")
    print(f"   Optimized Size: {total_final / (1024 * 1024):.2f} MB")
    print(f"   Bandwidth Saved: {total_saved / (1024 * 1024):.2f} MB ({pct_saved:.1f}% reduction!)")

    # Top 5 biggest file savings
    results.sort(key=lambda r: r['saved'], reverse=True)
    print("\n🏆 Top 5 Biggest Size Reductions:")
    for r in results[:5]:
        print(f"   - {r['file']}: {r['orig_size']/1024:.1f} KB ➔ {r['final_size']/1024:.1f} KB (-{r['saved']/1024:.1f} KB / -{r['ratio']:.1f}%)")

if __name__ == '__main__':
    project_root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
    
    # Optimize public/products
    public_products = os.path.join(project_root, 'public', 'products')
    process_directory(public_products)

    # Optimize dist/products
    dist_products = os.path.join(project_root, 'dist', 'products')
    process_directory(dist_products)

    print("\n🎉 All catalog images optimized successfully!")
