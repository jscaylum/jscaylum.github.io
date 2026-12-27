#!/usr/bin/env python3
"""Build jscaylum's discography from Spotify release metadata."""

import argparse
import base64
import json
import os
import re
import sys
from datetime import date, datetime
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo


ARTIST_ID = '2kHjMhwByukNuZ6H170BGP'
ARTIST_URL = f'https://open.spotify.com/artist/{ARTIST_ID}'
ALBUMS_URL = f'https://api.spotify.com/v1/artists/{ARTIST_ID}/albums'


def request_data(request, *, html=False):
    try:
        with urlopen(request, timeout=20) as response:
            if html:
                return response.read().decode('utf-8')
            return json.load(response)
    except HTTPError as error:
        raise ValueError(f'Spotify returned HTTP {error.code} at {urlsplit(request.full_url).path}.') from None
    except (URLError, TimeoutError):
        raise ValueError('Could not reach Spotify.') from None


def access_token(client_id, client_secret):
    credentials = base64.b64encode(f'{client_id}:{client_secret}'.encode()).decode()
    response = request_data(Request(
        'https://accounts.spotify.com/api/token',
        data=urlencode({'grant_type': 'client_credentials'}).encode(),
        headers={'Authorization': f'Basic {credentials}', 'Content-Type': 'application/x-www-form-urlencoded'},
    ))
    return response['access_token']


def spotify_artwork(images):
    for image in images:
        url = image['url']
        parsed = urlsplit(url)
        if parsed.scheme == 'https' and parsed.hostname and parsed.hostname.endswith(('.scdn.co', '.spotifycdn.com')):
            return url
    return None


def public_release(album, today):
    if album.get('album_group') == 'appears_on':
        return None
    name = album['name'].strip()
    album_id = album['id']
    release_date = album['release_date']
    release_type = album['album_type']
    if not name or release_type not in ('single', 'ep', 'album', 'compilation'):
        raise ValueError('Invalid Spotify release name or type.')
    if not re.fullmatch(r'[a-zA-Z0-9]{22}', album_id) or not re.fullmatch(r'\d{4}(-\d{2}){0,2}', release_date):
        raise ValueError('Spotify returned an invalid album ID or release date.')
    # Spotify can supply a year, a month or an exact date.
    if date.fromisoformat(release_date + '-01' * (2 - release_date.count('-'))) > today:
        return None
    if release_type == 'single' and 4 <= album.get('total_tracks', 0) <= 6:
        release_type = 'ep'
    return {
        'name': name,
        'type': release_type,
        'year': release_date[:4],
        'releaseDate': release_date,
        'spotifyUrl': f'https://open.spotify.com/album/{album_id}',
        'artUrl': spotify_artwork(album['images']),
    }


def api_albums(token):
    query = {'include_groups': 'album,single,compilation', 'market': 'GB', 'limit': 10, 'offset': 0}
    while True:
        # Only send credentials to Spotify's Web API, never to a pagination URL.
        page = request_data(Request(f'{ALBUMS_URL}?{urlencode(query)}', headers={'Authorization': f'Bearer {token}'}))
        albums = page['items']
        yield from albums
        if not page['next']:
            break
        if not albums:
            raise ValueError('Spotify returned an empty page before the catalog ended.')
        query['offset'] += len(albums)


class SpotifyPage(HTMLParser):
    """Read the public album links and Open Graph fields, ignoring player data."""

    def __init__(self, url):
        super().__init__()
        self.meta = {}
        self.artists = set()
        self.albums = {}
        self.feed(request_data(Request(url, headers={'Accept-Language': 'en-GB,en;q=0.9'}), html=True))
        self.close()
        if self.meta.get('og:url') != url:
            raise ValueError(f'Could not verify the Spotify page for {url}.')

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        if tag == 'meta':
            key = fields.get('name') or fields.get('property')
            value = fields.get('content', '')
            if key == 'music:musician':
                self.artists.add(value)
            self.meta[key] = value
        elif tag == 'a':
            match = re.fullmatch(r'(?:https://open\.spotify\.com)?/album/([a-zA-Z0-9]{22})', fields.get('href', ''))
            if match:
                self.albums[match[1]] = None


def profile_albums():
    # Without API keys, use the releases Spotify shows on the public profile.
    # Do not assume every album linked there belongs to this artist.
    profile = SpotifyPage(ARTIST_URL)
    for album_id in profile.albums:
        page = SpotifyPage(f'https://open.spotify.com/album/{album_id}')
        if not page.artists:
            raise ValueError('Spotify did not supply album artist credits.')
        if ARTIST_URL not in page.artists:
            continue
        info = page.meta
        kind = re.search(r'·\s*(Album|Single|EP|Compilation)\s*·', info['og:description'], re.IGNORECASE)
        if not kind:
            raise ValueError('Unrecognised Spotify album metadata.')
        # The plain description preserves punctuation and featured artist names.
        name = re.fullmatch(r'Listen to (.+) on Spotify\. .*', info['description'])
        if not name:
            raise ValueError('Missing Spotify album title.')
        yield {
            'id': album_id,
            'name': name[1],
            'album_type': kind[1].lower(),
            'release_date': info['music:release_date'],
            'images': [{'url': info['og:image']}],
        }


def fetch_discography(token, today):
    releases = {}
    for album in api_albums(token) if token else profile_albums():
        release = public_release(album, today)
        if release:
            releases.setdefault(album['id'], release)
    if not releases:
        raise ValueError('Spotify returned no released albums or singles.')
    return sorted(releases.values(), key=lambda release: release['releaseDate'], reverse=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='Path to the generated discography.json')
    args = parser.parse_args()
    client_id = os.getenv('SPOTIFY_CLIENT_ID')
    secret = os.getenv('SPOTIFY_CLIENT_SECRET')
    try:
        if bool(client_id) != bool(secret):
            sys.exit('Set both SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET, or leave both unset.')
        token = access_token(client_id, secret) if client_id else None
        today = datetime.now(ZoneInfo('Europe/London')).date()
        releases = fetch_discography(token, today)
    except ValueError as error:
        sys.exit(str(error))
    except (KeyError, TypeError, AttributeError):
        sys.exit('Unexpected Spotify metadata. Leaving the previous catalog intact.')

    args.output.write_text(json.dumps(releases, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    source = 'Spotify Web API' if token else 'public Spotify profile'
    print(f'Generated discography with {len(releases)} releases from the {source}.')


if __name__ == '__main__':
    main()
