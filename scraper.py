#!/usr/bin/env python3
"""
Amazon Scraper for Web Interface
- Returns structured JSON data
"""

import requests
from bs4 import BeautifulSoup
import sys
import re
import json

HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
    "Accept-Language": "en-US,en;q=0.9"
}

def scrape_amazon(url):
    try:
        print(f"🔍 Starting to scrape: {url}", file=sys.stderr)
        r = requests.get(url, headers=HEADERS, timeout=30)
        if r.status_code != 200:
            return {"success": False, "error": f"Failed to fetch page. Status code: {r.status_code}"}
        
        soup = BeautifulSoup(r.text, "html.parser")

        # Title
        title_elem = soup.find(id="productTitle")
        title = title_elem.text.strip() if title_elem else "N/A"
        print(f"📝 Title found: {title[:50]}...", file=sys.stderr)

        # Product Description
        desc_elem = soup.find(id="productDescription")
        product_description = desc_elem.text.strip() if desc_elem else "N/A"

        # About this Item - Feature Bullets
        bullets = []
        about_div = soup.find("div", id="feature-bullets")
        if about_div:
            list_items = about_div.find_all("li")
            for li in list_items:
                text = li.get_text(strip=True)
                if text and "about this item" not in text.lower() and text not in bullets:
                    bullets.append(text)

        # Extract Product Details from detailBulletsWrapper_feature_div
        product_details = {}
        manufacturing_details = {}
        additional_info = {}

        detail_bullets_div = soup.find("div", id="detailBulletsWrapper_feature_div")
        if detail_bullets_div:
            print("📋 Found detailBulletsWrapper_feature_div section", file=sys.stderr)
            
            # Find all list items in the detail bullets
            list_items = detail_bullets_div.find_all("li", class_="a-list-item")
            
            for li in list_items:
                # Find the key (bold text) and value
                key_spans = li.find_all("span", class_="a-text-bold")
                value_spans = li.find_all("span")
                
                if key_spans:
                    key_span = key_spans[0]
                    key = key_span.get_text(strip=True)
                    
                    # Clean the key - remove trailing colon and special characters
                    key = re.sub(r'[:\s&rlm;&lrm;]+$', '', key).strip()
                    
                    # Get the value - it's usually in the next span after the key span
                    # We need to find the span that contains the actual value
                    value = ""
                    
                    # Method 1: Look for spans that don't have a-text-bold class
                    for span in value_spans:
                        if 'a-text-bold' not in span.get('class', []):
                            text = span.get_text(strip=True)
                            if text and text != key:
                                value = text
                                break
                    
                    # Method 2: If no value found, extract from the entire li text
                    if not value:
                        full_text = li.get_text(strip=True)
                        # Remove the key part to get the value
                        value = full_text.replace(key, "").strip(": ").strip()
                    
                    # Clean the value
                    value = re.sub(r'^[:\s&rlm;&lrm;]+', '', value).strip()
                    
                    if key and value:
                        # Skip Best Sellers Rank and Customer Reviews
                        if "Best Sellers Rank" not in key and "Customer Reviews" not in key:
                            print(f"   - {key}: {value}", file=sys.stderr)
                            
                            # Categorize the details
                            if any(field in key.lower() for field in ['manufacturer', 'packer', 'importer', 'country of origin', 'item weight', 'item dimensions', 'asin', 'item model number']):
                                manufacturing_details[key] = value
                            else:
                                product_details[key] = value
        else:
            print("❌ detailBulletsWrapper_feature_div not found", file=sys.stderr)

        # If no product details found in the main section, try alternative locations
        if not product_details and not manufacturing_details:
            print("🔍 Trying alternative locations for product details...", file=sys.stderr)
            
            # Try detailBullets_feature_div directly
            detail_div = soup.find("div", id="detailBullets_feature_div")
            if detail_div:
                print("📋 Found detailBullets_feature_div section", file=sys.stderr)
                list_items = detail_div.find_all("li")
                for li in list_items:
                    key_span = li.find("span", class_="a-text-bold")
                    if key_span:
                        key = key_span.get_text(strip=True).rstrip(":")
                        full_text = li.get_text(strip=True)
                        key_text = key_span.get_text(strip=True)
                        value = full_text.replace(key_text, "").strip(": ")
                        if key and value and "Best Sellers Rank" not in key and "Customer Reviews" not in key:
                            if any(field in key.lower() for field in ['manufacturer', 'packer', 'importer', 'country of origin', 'item weight', 'item dimensions', 'asin', 'item model number']):
                                manufacturing_details[key] = value
                            else:
                                product_details[key] = value
                            print(f"   - {key}: {value}", file=sys.stderr)

        # Extract only the 7 main product images
        images = []
        
        # Look for main product image container
        image_container = soup.find("div", id="imageBlock")
        if image_container:
            img_elements = image_container.find_all("img", {"src": re.compile(r"\.(jpg|jpeg|png|webp)")})
            for img in img_elements:
                src = img.get("src", "")
                if src and ("images-na.ssl-images-amazon.com" in src or "m.media-amazon.com" in src):
                    high_res = (src.replace("._SL75_", "._SL500_")
                                 .replace("._SL100_", "._SL500_")
                                 .replace("._SL150_", "._SL500_")
                                 .replace("._SL200_", "._SL500_"))
                    if high_res not in images:
                        images.append(high_res)
                        print(f"🖼️ Found product image: {high_res[:80]}...", file=sys.stderr)
                    if len(images) >= 7:
                        break

        # If not enough images, try alternative approach
        if len(images) < 7:
            img_elements = soup.find_all("img", {"src": re.compile(r"\.(jpg|jpeg|png|webp)")})
            for img in img_elements:
                if len(images) >= 7:
                    break
                src = img.get("src", "")
                alt = img.get("alt", "").lower()
                
                # Filter for product images only
                if (src and 
                    ("images-na.ssl-images-amazon.com" in src or "m.media-amazon.com" in src) and
                    not any(size in src for size in ["._SL75_", "._SL100_", "sprites", "icon", "logo"]) and
                    not any(keyword in alt for keyword in ['icon', 'logo', 'arrow', 'cart', 'buy'])):
                    
                    high_res = (src.replace("._SL75_", "._SL500_")
                                 .replace("._SL100_", "._SL500_")
                                 .replace("._SL150_", "._SL500_")
                                 .replace("._SL200_", "._SL500_"))
                    if high_res not in images:
                        images.append(high_res)
                        print(f"🖼️ Found product image: {high_res[:80]}...", file=sys.stderr)

        # Extract ASIN from URL or page
        asin_match = re.search(r"/dp/([A-Z0-9]{10})", url)
        asin = asin_match.group(1) if asin_match else "unknown"

        # If ASIN not in manufacturing details, try to find it in the page
        if asin == "unknown":
            asin_pattern = re.search(r'"asin":"([A-Z0-9]{10})"', r.text)
            if asin_pattern:
                asin = asin_pattern.group(1)

        # Ensure ASIN is in manufacturing details if found
        if asin != "unknown" and "ASIN" not in manufacturing_details:
            manufacturing_details["ASIN"] = asin

        result = {
            "success": True,
            "title": title,
            "description": product_description,
            "bullets": bullets,
            "productDetails": product_details if product_details else {"status": "No data available"},
            "additionalInfo": additional_info,
            "manufacturingDetails": manufacturing_details,
            "images": images[:7],  # Return only first 7 images
            "asin": asin
        }
        
        print(f"✅ Successfully scraped product: {title[:50]}...", file=sys.stderr)
        print(f"📊 Found {len(product_details)} product details", file=sys.stderr)
        print(f"🏭 Found {len(manufacturing_details)} manufacturing details", file=sys.stderr)
        print(f"🖼️ Found {len(images)} product images", file=sys.stderr)
        return result

    except Exception as e:
        print(f"❌ Error during scraping: {str(e)}", file=sys.stderr)
        return {"success": False, "error": str(e)}

def main():
    if len(sys.argv) < 2:
        error_result = {"success": False, "error": "URL parameter required"}
        print(json.dumps(error_result))
        return

    url = sys.argv[1]
    result = scrape_amazon(url)
    print(json.dumps(result, ensure_ascii=False))

if __name__ == "__main__":
    main()

