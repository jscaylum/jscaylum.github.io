#!/usr/bin/env python3
"""Build the public discography catalog from Spotify's Web API."""

import argparse
import base64
import json
import os
import re
import sys
from datetime import date, datetime
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo


ARTIST_ID = '2kHjMhwByukNuZ6H170BGP'
ALBUMS_URL = f'https://api.spotify.com/v1/artists/{ARTIST_ID}/albums'


def request_json(request):
    try:
        with urlopen(request, timeout=20) as response:
            return json.load(response)
    except HTTPError as error:
        raise ValueError(f'Spotify returned HTTP {error.code} at {urlsplit(request.full_url).path}.') from None
    except (URLError, TimeoutError):
        raise ValueError('Could not reach Spotify.') from None


def access_token(client_id, client_secret):
    credentials = base64.b64encode(f'{client_id}:{client_secret}'.encode()).decode()
    response = request_json(Request(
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
    name = album['name'].strip()
    if not name or album.get('album_group') == 'appears_on':
        return None

    album_id = album['id']
    release_date = album['release_date']
    if not re.fullmatch(r'[a-zA-Z0-9]{22}', album_id) or not re.fullmatch(r'\d{4}(-\d{2}){0,2}', release_date):
        raise ValueError('Spotify returned an invalid album ID or release date.')
    if len(release_date) == 10 and date.fromisoformat(release_date) > today:
        return None

    release_type = album['album_type']
    if release_type == 'single' and 4 <= album['total_tracks'] <= 6:
        release_type = 'ep'
    return {
        'name': name,
        'type': release_type,
        'year': release_date[:4],
        'releaseDate': release_date,
        'spotifyUrl': f'https://open.spotify.com/album/{album_id}',
        'artUrl': spotify_artwork(album['images']),
    }


def fetch_discography(token, today):
    releases = {}
    query = {'include_groups': 'album,single,compilation', 'market': 'GB', 'limit': 10, 'offset': 0}
    while True:
        # Build each request here so the token is only sent to the Spotify API.
        page = request_json(Request(f'{ALBUMS_URL}?{urlencode(query)}', headers={'Authorization': f'Bearer {token}'}))
        albums = page['items']
        for album in albums:
            release = public_release(album, today)
            if release:
                releases.setdefault(album['id'], release)
        if not page['next']:
            break
        if not albums:
            raise ValueError('Spotify returned an empty page before the catalog ended.')
        query['offset'] += len(albums)

    if not releases:
        raise ValueError('Spotify returned no released albums or singles.')
    return sorted(releases.values(), key=lambda release: release['releaseDate'], reverse=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='Path to the generated discography.json')
    args = parser.parse_args()

    try:
        token = access_token(os.environ['SPOTIFY_CLIENT_ID'], os.environ['SPOTIFY_CLIENT_SECRET'])
        today = datetime.now(ZoneInfo('Europe/London')).date()
        releases = fetch_discography(token, today)
    except ValueError as error:
        sys.exit(str(error))
    except (KeyError, TypeError, AttributeError):
        sys.exit('Spotify sync requires both credentials and a valid API response.')

    args.output.write_text(json.dumps(releases, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Generated discography with {len(releases)} Spotify releases.')


if __name__ == '__main__':
    main()
