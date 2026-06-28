import os
import time
import hashlib
import requests
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request
from bs4 import BeautifulSoup

app = Flask(__name__)

CACHE_FILE = "feed_cache.xml"
CACHE_EXPIRY = 3600  # 1 hour in seconds
FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def get_feed_xml(force_refresh=False):
    """
    Fetches the Atom feed XML. Uses a local file cache to prevent excessive requests,
    unless force_refresh is True.
    """
    # Check if cache is valid
    if not force_refresh and os.path.exists(CACHE_FILE):
        mtime = os.path.getmtime(CACHE_FILE)
        if time.time() - mtime < CACHE_EXPIRY:
            with open(CACHE_FILE, "rb") as f:
                return f.read()

    # Fetch new feed content
    try:
        response = requests.get(FEED_URL, timeout=15)
        response.raise_for_status()
        xml_data = response.content
        
        # Save to cache
        with open(CACHE_FILE, "wb") as f:
            f.write(xml_data)
            
        return xml_data
    except Exception as e:
        # Fallback to cache if error occurs
        if os.path.exists(CACHE_FILE):
            with open(CACHE_FILE, "rb") as f:
                return f.read()
        raise e

def parse_entry_content(content_html):
    """
    Parses the entry's HTML content and splits it into individual update sections
    based on <h3> elements.
    """
    if not content_html:
        return []
        
    soup = BeautifulSoup(content_html, 'html.parser')
    current_category = "General"
    current_content_parts = []
    updates = []
    
    # Generate unique sub-id helper
    def add_update(category, parts):
        if not parts:
            return
        # Render HTML string
        html_str = "".join(str(c) for c in parts).strip()
        if not html_str:
            return
            
        # Clean text for sharing
        # Create a temp soup for clean text output
        temp_soup = BeautifulSoup(html_str, 'html.parser')
        text_str = temp_soup.get_text().strip()
        
        # Generate a unique hash for this content snippet
        content_hash = hashlib.md5(html_str.encode('utf-8')).hexdigest()[:8]
        
        updates.append({
            'id': content_hash,
            'category': category,
            'html': html_str,
            'text': text_str
        })

    for child in soup.contents:
        # If we hit an h3, it denotes a new category
        if child.name == 'h3':
            # Save the accumulated content under the previous category
            add_update(current_category, current_content_parts)
            current_content_parts = []
            current_category = child.get_text().strip()
        else:
            current_content_parts.append(child)
            
    # Add final section
    add_update(current_category, current_content_parts)
    
    return updates

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    """
    API endpoint that returns the structured release notes.
    Accepts optional 'refresh=true' parameter.
    """
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    
    try:
        xml_data = get_feed_xml(force_refresh)
        
        # Parse XML
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        root = ET.fromstring(xml_data)
        
        entries = []
        for entry in root.findall('atom:entry', ns):
            title = entry.find('atom:title', ns).text
            updated = entry.find('atom:updated', ns).text
            content_elem = entry.find('atom:content', ns)
            content_html = content_elem.text if content_elem is not None else ""
            
            link_elem = entry.find('atom:link', ns)
            link = link_elem.get('href') if link_elem is not None else ""
            
            # Split the entry html into individual updates
            updates = parse_entry_content(content_html)
            
            entries.append({
                'date': title,  # Typically title is the human-readable date, e.g. "June 25, 2026"
                'updated': updated,
                'link': link,
                'updates': updates
            })
            
        return jsonify({
            'status': 'success',
            'cached_at': time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(os.path.getmtime(CACHE_FILE))),
            'entries': entries
        })
        
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

@app.route('/api/verify_mastodon', methods=['POST'])
def verify_mastodon():
    """
    Verifies Mastodon credentials by calling the account verification endpoint.
    """
    data = request.json or {}
    instance = data.get('instance', '').strip()
    access_token = data.get('access_token', '').strip()
    
    if not instance or not access_token:
        return jsonify({'status': 'error', 'message': 'Missing instance URL or access token.'}), 400
        
    # Clean instance url
    instance = instance.replace('https://', '').replace('http://', '').split('/')[0]
    verify_url = f"https://{instance}/api/v1/accounts/verify_credentials"
    
    try:
        headers = {'Authorization': f'Bearer {access_token}'}
        response = requests.get(verify_url, headers=headers, timeout=10)
        
        if response.status_code == 200:
            user_data = response.json()
            return jsonify({
                'status': 'success',
                'username': user_data.get('username'),
                'display_name': user_data.get('display_name') or user_data.get('username'),
                'avatar': user_data.get('avatar'),
                'url': user_data.get('url')
            })
        else:
            return jsonify({
                'status': 'error',
                'message': f'Failed to verify credentials. Status code: {response.status_code}'
            }), response.status_code
    except Exception as e:
        return jsonify({'status': 'error', 'message': str(e)}), 500

@app.route('/api/toot', methods=['POST'])
def post_toot():
    """
    Posts a toot to the user's Mastodon account.
    """
    data = request.json or {}
    instance = data.get('instance', '').strip()
    access_token = data.get('access_token', '').strip()
    status_text = data.get('status', '').strip()
    
    if not instance or not access_token or not status_text:
        return jsonify({'status': 'error', 'message': 'Missing required fields (instance, token, or status).'}), 400
        
    # Clean instance url
    instance = instance.replace('https://', '').replace('http://', '').split('/')[0]
    toot_url = f"https://{instance}/api/v1/statuses"
    
    try:
        headers = {
            'Authorization': f'Bearer {access_token}',
            'Content-Type': 'application/json'
        }
        payload = {
            'status': status_text
        }
        response = requests.post(toot_url, headers=headers, json=payload, timeout=10)
        
        if response.status_code in [200, 201]:
            toot_data = response.json()
            return jsonify({
                'status': 'success',
                'url': toot_data.get('url')
            })
        else:
            error_msg = response.json().get('error', 'Unknown Mastodon API error.')
            return jsonify({
                'status': 'error',
                'message': f'Mastodon API error: {error_msg} (Status: {response.status_code})'
            }), response.status_code
    except Exception as e:
        return jsonify({'status': 'error', 'message': str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
