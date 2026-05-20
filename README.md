# StarWeather 🌌☀️

StarWeather is an ultra-premium, dark-themed, glassmorphic single-page weather dashboard. It integrates a high-performance Python (FastAPI) backend with a highly responsive, modern vanilla HTML/CSS/JS frontend. 

![StarWeather Mockup](https://raw.githubusercontent.com/sahilam18/StarWeather/main/screenshot.png) *(Placeholder/replace with actual screenshot if available)*

---

## ✨ Features

- **Fluid Glassmorphic UI**: Gorgeous transparent overlays, vibrant backdrop-blur filters, HSL color themes, and ambient lighting that matches the current atmospheric state.
- **Meteorological SVGs**: Inline, scalable, and responsive weather widgets with custom keyframe animations representing clear, rainy, snowy, stormy, and cloudy skies.
- **24-Hour Trend Visualization**: High-fidelity line charts detailing temperature and precipitation probability generated with Chart.js.
- **Automated Startup Geolocation**: Prompt-driven client-side GPS location integration, backed by robust error handlers and a graceful backup city fallback (Paris).
- **Backend Analytics Engine**: Custom Python recommendations providing environmental advice, clothing advisories, and outdoor activity suitability.
- **Optimized Open-Meteo API proxies**: Fully functional debounced location geocoding search and weather forecast synchronization endpoints without requiring API keys.

---

## 🛠️ Tech Stack

- **Backend**: FastAPI (Python 3.14+), Uvicorn, HTTPX
- **Frontend**: Vanilla HTML5, Modern CSS3 (CSS Variables, Flexbox/Grid, Animations), ES6 JavaScript
- **Libraries**: Chart.js (Canvas-based data representation)
- **APIs**: Open-Meteo Geocoding and Meteorological Forecasting APIs

---

## 🚀 Setup & Launch Instructions

Follow these quick steps to get StarWeather running locally on your device:

### 1. Prerequisites
Ensure you have **Python 3.10+** installed on your machine.

### 2. Clone the Repository
```bash
git clone https://github.com/<your-username>/StarWeather.git
cd StarWeather
```

### 3. Create and Activate a Virtual Environment
- **Windows (PowerShell)**:
  ```powershell
  python -m venv venv
  .\venv\Scripts\Activate.ps1
  ```
- **macOS / Linux**:
  ```bash
  python -m venv venv
  source venv/bin/activate
  ```

### 4. Install Dependencies
```bash
pip install -r requirements.txt
```

### 5. Start the Web Server
Launch the development server with hot-reloading enabled:
```bash
python -m uvicorn backend:app --reload --host 127.0.0.1 --port 8000
```

### 6. View the Dashboard
Open your favorite browser and navigate to:
```
http://127.0.0.1:8000
```

---

## 👥 Credits

Designed and Built by **Sahil**  
📧 Get In Touch: [sahilam18.sa@gmail.com](mailto:sahilam18.sa@gmail.com)
