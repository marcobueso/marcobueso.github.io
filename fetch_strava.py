"""
fetch_strava.py — Fetches running data from Strava API and writes it to strava.js

Usage:
    python fetch_strava.py

Setup:
    1. Create an app at https://www.strava.com/settings/api
    2. Complete the OAuth flow to get your initial tokens (see instructions below)
    3. Create a .env file with your credentials (see .env.example)
    4. Run this script to populate strava.js with real data
    5. Commit the updated strava.js and push to GitHub Pages

Requirements:
    pip install requests python-dotenv
"""

import os
import json
import re
import requests
from datetime import datetime, timedelta
from dotenv import load_dotenv

load_dotenv()

CLIENT_ID = os.getenv("STRAVA_CLIENT_ID")
CLIENT_SECRET = os.getenv("STRAVA_CLIENT_SECRET")
REFRESH_TOKEN = os.getenv("STRAVA_REFRESH_TOKEN")

STRAVA_JS_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "strava.js")
STRAVA_TEMPLATE_SECTION = "// ─── Unit State ───"


def get_access_token():
    """Exchange refresh token for a fresh access token."""
    print("🔑 Refreshing access token...")
    resp = requests.post("https://www.strava.com/oauth/token", data={
        "client_id": CLIENT_ID,
        "client_secret": CLIENT_SECRET,
        "refresh_token": REFRESH_TOKEN,
        "grant_type": "refresh_token"
    })
    resp.raise_for_status()
    data = resp.json()

    # Optionally update .env with new refresh token if it changed
    new_refresh = data.get("refresh_token")
    if new_refresh and new_refresh != REFRESH_TOKEN:
        print(f"⚠️  Refresh token rotated. Update STRAVA_REFRESH_TOKEN in your .env file.")
        print(f"   New token: {new_refresh}")

    return data["access_token"]


def fetch_athlete(token):
    """Fetch authenticated athlete profile."""
    headers = {"Authorization": f"Bearer {token}"}
    resp = requests.get("https://www.strava.com/api/v3/athlete", headers=headers)
    resp.raise_for_status()
    return resp.json()


def fetch_athlete_stats(token, athlete_id):
    """Fetch athlete stats (YTD, all-time totals)."""
    headers = {"Authorization": f"Bearer {token}"}
    resp = requests.get(
        f"https://www.strava.com/api/v3/athletes/{athlete_id}/stats",
        headers=headers
    )
    resp.raise_for_status()
    return resp.json()


def fetch_activities(token, per_page=100):
    """Fetch activities from the last 365 days, filtering to runs only."""
    headers = {"Authorization": f"Bearer {token}"}
    all_activities = []
    after_epoch = int((datetime.now() - timedelta(days=365)).timestamp())

    for page in range(1, 8):  # Up to 700 activities
        resp = requests.get(
            "https://www.strava.com/api/v3/athlete/activities",
            headers=headers,
            params={"per_page": per_page, "page": page, "after": after_epoch}
        )
        resp.raise_for_status()
        activities = resp.json()
        if not activities:
            break
        all_activities.extend(activities)

    # Filter to runs only
    runs = [a for a in all_activities if a.get("type") == "Run"]
    # Sort most-recent-first (Strava returns chronological order with 'after' param)
    runs.sort(key=lambda a: a["start_date_local"], reverse=True)
    print(f"📊 Fetched {len(runs)} runs from {len(all_activities)} total activities")
    return runs


def compute_weekly_mileage(activities, weeks=12):
    """Compute weekly mileage for the last N weeks."""
    today = datetime.now()
    # Start of the current week (Monday)
    current_week_start = today - timedelta(days=today.weekday())
    first_week_start = current_week_start - timedelta(weeks=weeks - 1)

    # Initialize weekly buckets
    weekly = {}
    for i in range(weeks):
        ws = first_week_start + timedelta(weeks=i)
        key = ws.strftime("%Y-%m-%d")
        weekly[key] = 0.0

    # Bin activities into weeks
    for act in activities:
        act_date = datetime.strptime(act["start_date_local"][:10], "%Y-%m-%d")
        act_week_start = act_date - timedelta(days=act_date.weekday())
        key = act_week_start.strftime("%Y-%m-%d")
        if key in weekly:
            weekly[key] += act["distance"] / 1000  # meters → km

    return [{"weekStart": k, "distance": round(v, 1)} for k, v in sorted(weekly.items())]


def compute_personal_records(activities):
    """
    Compute best efforts for common distances from activity data.
    Uses Strava's best_efforts field if available (requires detailed activity fetch),
    otherwise computes from overall activity distance/time.
    """
    prs = {}

    # Track fastest times for standard distances
    distance_buckets = {
        "5K": (4500, 5500),       # 4.5-5.5 km
        "10K": (9500, 10500),     # 9.5-10.5 km
        "Half Marathon": (20500, 22000),  # 20.5-22 km
    }

    for dist_name, (lo, hi) in distance_buckets.items():
        matching = [
            a for a in activities
            if lo <= a["distance"] <= hi and a.get("moving_time")
        ]
        if matching:
            best = min(matching, key=lambda a: a["moving_time"])
            prs[dist_name] = {
                "time": best["moving_time"],
                "date": best["start_date_local"][:10]
            }

    # Longest run
    if activities:
        longest = max(activities, key=lambda a: a["distance"])
        prs["Longest Run"] = {
            "distance": round(longest["distance"] / 1000, 1),
            "date": longest["start_date_local"][:10]
        }

    return prs


def build_strava_data(activities, stats):
    """Build the stravaData object from API responses."""
    ytd_run = stats.get("ytd_run_totals", {})

    # Build recent runs list (last 20) with polyline and start location
    recent = []
    for act in activities[:20]:
        dist_km = act["distance"] / 1000
        time_min = act["moving_time"] / 60
        pace = time_min / dist_km if dist_km > 0 else 0

        polyline = None
        act_map = act.get("map", {})
        if act_map:
            polyline = act_map.get("summary_polyline") or None

        recent.append({
            "name": act["name"],
            "date": act["start_date_local"][:10],
            "distance": round(dist_km, 2),
            "movingTime": act["moving_time"],
            "averagePace": round(pace, 2),
            "totalElevation": round(act.get("total_elevation_gain", 0)),
            "averageHeartrate": act.get("average_heartrate"),
            "startLatlng": act.get("start_latlng"),
            "polyline": polyline,
            "type": "Run"
        })

    # Build allRuns for consistency calendar and cumulative goal tracker
    all_runs = []
    for act in activities:
        all_runs.append({
            "date": act["start_date_local"][:10],
            "distance": round(act["distance"] / 1000, 2)
        })

    return {
        "lastUpdated": datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
        "ytdStats": {
            "totalRuns": ytd_run.get("count", 0),
            "totalDistance": round(ytd_run.get("distance", 0) / 1000, 1),
            "totalTime": ytd_run.get("moving_time", 0),
            "totalElevation": round(ytd_run.get("elevation_gain", 0))
        },
        "recentRuns": recent,
        "allRuns": all_runs,
        "weeklyMileage": compute_weekly_mileage(activities),
        "personalRecords": compute_personal_records(activities)
    }


def write_strava_js(data):
    """
    Write the updated stravaData to strava.js while preserving
    all the rendering/chart code below the data section.
    """
    # Read existing strava.js to get the template code
    with open(STRAVA_JS_PATH, "r", encoding="utf-8") as f:
        existing_content = f.read()

    # Find where the template code starts
    template_idx = existing_content.find(STRAVA_TEMPLATE_SECTION)
    if template_idx == -1:
        print("❌ Could not find template section marker in strava.js")
        return False

    template_code = existing_content[template_idx:]

    # Build the new data section
    data_json = json.dumps(data, indent=4, ensure_ascii=False)

    new_content = (
        f"// Strava Running Dashboard\n"
        f"// Auto-generated by fetch_strava.py on {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}\n"
        f"// Do not edit the data section manually — run: python fetch_strava.py\n\n"
        f"const stravaData = {data_json};\n\n\n"
        f"{template_code}"
    )

    with open(STRAVA_JS_PATH, "w", encoding="utf-8") as f:
        f.write(new_content)

    return True


def main():
    if not all([CLIENT_ID, CLIENT_SECRET, REFRESH_TOKEN]):
        print("❌ Missing Strava API credentials. Create a .env file with:")
        print("   STRAVA_CLIENT_ID=your_client_id")
        print("   STRAVA_CLIENT_SECRET=your_client_secret")
        print("   STRAVA_REFRESH_TOKEN=your_refresh_token")
        print("\n   See .env.example for details.")
        return

    try:
        token = get_access_token()
        athlete = fetch_athlete(token)
        print(f"👤 Authenticated as: {athlete['firstname']} {athlete['lastname']}")

        stats = fetch_athlete_stats(token, athlete["id"])
        activities = fetch_activities(token)

        data = build_strava_data(activities, stats)

        if write_strava_js(data):
            print(f"\n✅ strava.js updated successfully!")
            print(f"   • {data['ytdStats']['totalRuns']} YTD runs")
            print(f"   • {data['ytdStats']['totalDistance']} km total distance")
            print(f"   • {len(data['recentRuns'])} recent runs")
            print(f"   • {len(data['weeklyMileage'])} weeks of mileage data")
            print(f"   • {len(data['personalRecords'])} personal records")
            print(f"   • {len(data['allRuns'])} total runs (calendar/goal data)")
            routes = sum(1 for r in data['recentRuns'] if r.get('polyline'))
            print(f"   • {routes} runs with route polylines")
            print(f"\n📁 Now commit and push strava.js to update your site.")
        else:
            print("❌ Failed to write strava.js")

    except requests.exceptions.HTTPError as e:
        print(f"❌ Strava API error: {e}")
        if e.response is not None:
            print(f"   Response: {e.response.text}")
    except Exception as e:
        print(f"❌ Error: {e}")


if __name__ == "__main__":
    main()
