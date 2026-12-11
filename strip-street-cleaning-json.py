import json
import requests
import os
import time
from collections import defaultdict 

### Geoclient related variables
API_KEY = os.environ.get("GEOCLIENT_KEY")
URL = "https://api.nyc.gov/geoclient/v2/intersection.json"
MAX_REQUESTS_PER_SECOND = 100

session = requests.Session()
session.headers["Ocp-Apim-Subscription-Key"] = API_KEY 
successful_fetches = 0

def fetch_intersection_from_geoclient(params):
    global successful_fetches

    res = session.get(URL, params=params, timeout=10)
    res.raise_for_status()
    data = res.json().get("intersection", {})
    if "latitude" not in data or not data.get("xCoordinate"): 
        return None 
    successful_fetches += 1
    return { 
        "x": float(data["xCoordinate"]) if data.get("xCoordinate") else None, 
        "y": float(data["yCoordinate"]) if data.get("yCoordinate") else None
    }

def fetch_sign_approximate_coordinate(sign):
    # Always wait before making an API call, to make sure we always abide by the
    # geoclient rate limit
    wait_interval = 1 / MAX_REQUESTS_PER_SECOND
    time.sleep(wait_interval)

    # Fetch the midpoint of the two streets the sign is sandwiched between
    point_one = fetch_intersection_from_geoclient({
        "crossStreetOne": sign.get("on_street"), 
        "crossStreetTwo": sign.get("to_street"),
        "borough": sign.get("borough")
    })
    point_two = fetch_intersection_from_geoclient({
        "crossStreetOne": sign.get("on_street"), 
        "crossStreetTwo": sign.get("to_street"),
        "borough": sign.get("borough")
    })

    if not point_one or not point_two:
        return None, None
    return round((point_one["x"] + point_two["x"]) / 2), round((point_one["y"] + point_two["y"]) / 2)

if not API_KEY:
    raise Exception("GEOCLIENT_KEY environment variable needs to be set!")

with open("streetCleaning.json", encoding="utf-8") as j:
    items = json.load(j) 

filtered_items = defaultdict(list)

for item in items:
    if not "SANITATION BROOM SYMBOL" in item.get("sign_description", ""):
        continue 
    filtered_items[item["order_number"]].append(item) 

total_missing_coordinates = 0
all_filtered_items = []
for order_numer, signs in filtered_items.items(): 
    model_sign = next(filter(lambda sign: sign.get("sign_x_coord") and sign.get("sign_y_coord"), signs), None)

    if model_sign: 
        # Some signs do not have x and y coordinate populated. Sometimes, other signs with the
        # same order number may have it populated. If this is the case, copy the coordinates in
        # the signs are missing coordinates. 
        for sign in signs:
            if not sign.get("sign_x_coord"):
                sign["sign_x_coord"] = model_sign.get("sign_x_coord") 
            if not sign.get("sign_y_coord"):
                sign["sign_y_coord"] = model_sign.get("sign_y_coord")  
            all_filtered_items.append(sign)
    else: 
        # If none of the signs have coordinates, fetch them from geoclient instead. 
        x_coord, y_coord = fetch_sign_approximate_coordinate(signs[0])
        if not x_coord or not y_coord: 
            total_missing_coordinates += len(signs)
            continue
        for sign in signs: 
            sign["sign_x_coord"] = x_coord 
            sign["sign_y_coord"] = y_coord
            all_filtered_items.append(sign)

print(f"Fetched {successful_fetches} coordinates from geoclient")  
all_filtered_items = [sign for signs in filtered_items.values() for sign in signs]

with open("filteredStreetCleaning.json", "w") as j: 
    json.dump(all_filtered_items, j, indent=2)
print(f"Dumped {len(all_filtered_items)} out of {len(items)} (with {total_missing_coordinates} excluded due to missing coords) into filteredStreetCleaning.json")