from fastapi import FastAPI, HTTPException, Query
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
import httpx
import os

app = FastAPI(title="StarWeather API", description="High-performance backend for StarWeather app")

# Enable CORS for local testing/development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# WMO Weather Codes Mapping
WMO_CODES = {
    0: "Clear Sky",
    1: "Mainly Clear",
    2: "Partly Cloudy",
    3: "Overcast",
    45: "Foggy",
    48: "Depositing Rime Fog",
    51: "Light Drizzle",
    53: "Moderate Drizzle",
    55: "Dense Drizzle",
    56: "Light Freezing Drizzle",
    57: "Dense Freezing Drizzle",
    61: "Slight Rain",
    63: "Moderate Rain",
    65: "Heavy Rain",
    66: "Light Freezing Rain",
    67: "Heavy Freezing Rain",
    71: "Slight Snow Fall",
    73: "Moderate Snow Fall",
    75: "Heavy Snow Fall",
    77: "Snow Grains",
    80: "Slight Rain Showers",
    81: "Moderate Rain Showers",
    82: "Violent Rain Showers",
    85: "Slight Snow Showers",
    86: "Heavy Snow Showers",
    95: "Thunderstorm",
    96: "Thunderstorm with Slight Hail",
    99: "Thunderstorm with Heavy Hail"
}

def generate_weather_insights(weather_data: dict) -> dict:
    """
    Generates structured weather recommendations based on meteorological data.
    """
    try:
        current = weather_data.get("current", {})
        daily = weather_data.get("daily", {})
        
        temp = current.get("temperature_2m", 20)
        code = current.get("weather_code", 0)
        humidity = current.get("relative_humidity_2m", 50)
        wind_speed = current.get("wind_speed_10m", 0)
        
        uv_max = daily.get("uv_index_max", [0])[0] if daily.get("uv_index_max") else 0
        rain_prob = daily.get("precipitation_probability_max", [0])[0] if daily.get("precipitation_probability_max") else 0
        temp_max = daily.get("temperature_2m_max", [20])[0] if daily.get("temperature_2m_max") else 20
        temp_min = daily.get("temperature_2m_min", [15])[0] if daily.get("temperature_2m_min") else 15

        # Initialise recommendations
        activity_rec = "Great day for outdoor activities!"
        clothing_tip = "Wear comfortable clothing suitable for the current climate."
        uv_tip = "UV levels are safe."
        umbrella_needed = False
        wind_tip = "Wind conditions are calm."
        health_alert = "No severe weather health alerts."
        weather_summary = WMO_CODES.get(code, "Clear Sky")

        # 1. Weather condition & Umbrella check
        if code in [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82]:
            activity_rec = "Outdoor plans might get wet. Consider indoor activities."
            clothing_tip = "Wear a waterproof jacket or raincoat."
            umbrella_needed = True
        elif code in [71, 73, 75, 77, 85, 86]:
            activity_rec = "Snowy outside! Perfect for winter activities, but travel carefully."
            clothing_tip = "Layer up with thermal wear, gloves, and a heavy winter coat."
            umbrella_needed = True
        elif code in [95, 96, 99]:
            activity_rec = "Thunderstorms present! Stay indoors and secure loose items."
            clothing_tip = "Stay dry inside. Avoid using wired appliances."
            health_alert = "Severe storm warning! Avoid high spots and open fields."
            umbrella_needed = True

        # 2. Temperature Analysis
        if temp < 5:
            clothing_tip = "It's freezing! Wrap up in warm layers: thermal wear, a thick coat, scarf, and gloves."
            if activity_rec == "Great day for outdoor activities!":
                activity_rec = "Very cold outside. Keep outdoor ventures brief."
        elif temp < 15:
            clothing_tip = "Crisp and cool. A warm sweater or light jacket is recommended."
        elif temp > 30:
            clothing_tip = "Hot and dry! Wear loose, light-colored clothing and sunglasses."
            activity_rec = "Avoid heavy outdoor workouts during peak heat hours."
            health_alert = "High temperatures. Stay in the shade and drink plenty of fluids to avoid heat exhaustion."

        # 3. UV Index Advice
        if uv_max >= 3 and uv_max < 6:
            uv_tip = f"Moderate UV index ({uv_max}). Apply SPF 15+ sunscreen and wear sunglasses if outdoors."
        elif uv_max >= 6 and uv_max < 8:
            uv_tip = f"High UV index ({uv_max}). SPF 30+ sunscreen, sunglasses, and a hat are essential. Seek shade around midday."
        elif uv_max >= 8:
            uv_tip = f"Extreme UV index ({uv_max}). Heavy sun protection required. Limit sun exposure between 11 AM and 4 PM."

        # 4. Wind & Humidity Checks
        if wind_speed > 25:
            wind_tip = f"Breezy conditions ({wind_speed} km/h). Secure lightweight items outdoors."
        if wind_speed > 45:
            wind_tip = f"High winds warning ({wind_speed} km/h). Expect power fluctuations. Avoid driving high-profile vehicles."
            health_alert = "Wind warning! Watch out for flying debris and falling branches."

        if humidity > 85 and temp > 28:
            health_alert = "High humidity combined with heat. Feels much hotter than it is. Ensure good air circulation."

        # Umbrella suggestion based on rain probability
        if rain_prob > 50 and not umbrella_needed:
            umbrella_needed = True
            clothing_tip = "High chance of rain later. Packing an umbrella is highly recommended."

        return {
            "summary": weather_summary,
            "activity_recommendation": activity_rec,
            "clothing_tip": clothing_tip,
            "uv_tip": uv_tip,
            "umbrella_needed": umbrella_needed,
            "wind_tip": wind_tip,
            "health_alert": health_alert
        }
    except Exception as e:
        return {"error": f"Failed to compute insights: {str(e)}"}

@app.get("/api/search")
async def search_location(name: str = Query(..., min_length=2)):
    """
    Geocoding Autocomplete Proxy.
    Retrieves coordinates, timezone, and country information for a matching city.
    """
    url = "https://geocoding-api.open-meteo.com/v1/search"
    params = {
        "name": name,
        "count": 8,
        "language": "en",
        "format": "json"
    }
    
    async with httpx.AsyncClient(timeout=10.0) as client:
        try:
            response = await client.get(url, params=params)
            response.raise_for_status()
            data = response.json()
            return data.get("results", [])
        except httpx.HTTPStatusError as e:
            raise HTTPException(status_code=e.response.status_code, detail="Geocoding service unavailable")
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Internal error: {str(e)}")

@app.get("/api/weather")
async def get_weather(
    lat: float = Query(...),
    lon: float = Query(...),
    timezone: str = Query("auto")
):
    """
    Weather Proxy.
    Fetches rich current, hourly, and daily metrics, then enriches them with backend recommendations.
    """
    url = "https://api.open-meteo.com/v1/forecast"
    params = {
        "latitude": lat,
        "longitude": lon,
        "current": "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m",
        "hourly": "temperature_2m,relative_humidity_2m,dew_point_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,pressure_msl,wind_speed_10m,uv_index,is_day",
        "daily": "weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,sunrise,sunset,daylight_duration,uv_index_max,precipitation_sum,rain_sum,showers_sum,snowfall_sum,precipitation_hours,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant",
        "timezone": timezone
    }
    
    async with httpx.AsyncClient(timeout=10.0) as client:
        try:
            response = await client.get(url, params=params)
            response.raise_for_status()
            weather_data = response.json()
            
            # Enrich with insights computed on the backend
            weather_data["insights"] = generate_weather_insights(weather_data)
            return weather_data
        except httpx.HTTPStatusError as e:
            raise HTTPException(status_code=e.response.status_code, detail="Weather service unavailable")
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Internal error: {str(e)}")

# Mount static folder for serving HTML, CSS, and Javascript
# Make sure the directory exists before mounting
os.makedirs("static", exist_ok=True)

@app.get("/")
async def read_root():
    return FileResponse("static/index.html")

app.mount("/", StaticFiles(directory="static"), name="static")

