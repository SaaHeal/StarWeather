/* ==========================================================================
   StarWeather JS - Meteorological Engine & Dynamic Canvas Controller
   ========================================================================== */

document.addEventListener("DOMContentLoaded", () => {
    // Global Elements
    const searchInput = document.getElementById("search-input");
    const searchResults = document.getElementById("search-results");
    const geoBtn = document.getElementById("geo-btn");
    const loadingOverlay = document.getElementById("loading-overlay");

    // Weather Display Elements
    const cityName = document.getElementById("city-name");
    const countryCode = document.getElementById("country-code");
    const localTime = document.getElementById("local-time");
    const currentTemp = document.getElementById("current-temp");
    const weatherDescription = document.getElementById("weather-description");
    const weatherBadge = document.getElementById("weather-badge");
    const weatherSvgIcon = document.getElementById("weather-svg-icon");
    
    // Stats Elements
    const feelsLike = document.getElementById("feels-like");
    const humidity = document.getElementById("humidity");
    const windSpeed = document.getElementById("wind-speed");

    // Insights Elements
    const insightActivity = document.getElementById("insight-activity");
    const insightClothing = document.getElementById("insight-clothing");
    const insightUv = document.getElementById("insight-uv");
    const insightAdvisory = document.getElementById("insight-advisory");
    const rainIndicatorBanner = document.getElementById("rain-indicator-banner");

    // Atmospheric Metrics Elements
    const metricPressure = document.getElementById("metric-pressure");
    const metricClouds = document.getElementById("metric-clouds");
    const metricSunrise = document.getElementById("metric-sunrise");
    const metricSunset = document.getElementById("metric-sunset");

    // Outlook Container
    const weeklyForecastContainer = document.getElementById("weekly-forecast-container");

    // Chart Object Instance
    let hourlyChartInstance = null;
    let searchDebounceTimeout = null;

    // Default Starting Location: Paris
    const DEFAULT_LAT = 48.8566;
    const DEFAULT_LON = 2.3522;
    const DEFAULT_CITY = "Paris";
    const DEFAULT_COUNTRY = "FR";
    const DEFAULT_TIMEZONE = "Europe/Paris";

    // Initialize application
    init();

    function init() {
        // Event Listeners
        searchInput.addEventListener("input", handleSearchInput);
        document.addEventListener("click", handleOutsideClick);
        geoBtn.addEventListener("click", () => acquireLocation(false));

        // Attempt to load current location on startup
        acquireLocation(true);
    }

    /* --- DEBOUNCED SEARCH & AUTOCOMPLETE --- */
    function handleSearchInput(e) {
        const query = e.target.value.trim();
        clearTimeout(searchDebounceTimeout);

        if (query.length < 2) {
            searchResults.classList.add("hidden");
            return;
        }

        searchDebounceTimeout = setTimeout(async () => {
            try {
                const response = await fetch(`/api/search?name=${encodeURIComponent(query)}`);
                if (!response.ok) throw new Error("Search service offline");
                const data = await response.json();
                renderSuggestions(data);
            } catch (err) {
                console.error("Autocomplete search failed:", err);
            }
        }, 300);
    }

    function renderSuggestions(suggestions) {
        searchResults.innerHTML = "";
        
        if (!suggestions || suggestions.length === 0) {
            const emptyDiv = document.createElement("div");
            emptyDiv.className = "suggestion-item";
            emptyDiv.innerHTML = `<span class="city">No cities found</span>`;
            searchResults.appendChild(emptyDiv);
            searchResults.classList.remove("hidden");
            return;
        }

        suggestions.forEach(item => {
            const itemDiv = document.createElement("div");
            itemDiv.className = "suggestion-item";
            
            const stateText = item.admin1 ? `, ${item.admin1}` : "";
            const countryText = item.country ? `, ${item.country}` : "";
            
            itemDiv.innerHTML = `
                <span class="city">${item.name}</span>
                <span class="region">${stateText}${countryText} (${item.latitude.toFixed(2)}°, ${item.longitude.toFixed(2)}°)</span>
            `;
            
            itemDiv.addEventListener("click", () => {
                searchResults.classList.add("hidden");
                searchInput.value = "";
                fetchWeatherData(
                    item.latitude,
                    item.longitude,
                    item.name,
                    item.country_code || item.country || "",
                    item.timezone || "auto"
                );
            });
            searchResults.appendChild(itemDiv);
        });

        searchResults.classList.remove("hidden");
    }

    function handleOutsideClick(e) {
        if (!searchInput.contains(e.target) && !searchResults.contains(e.target)) {
            searchResults.classList.add("hidden");
        }
    }

    /* --- GEOLOCATION INTEGRATION --- */
    function acquireLocation(isStartup = false) {
        if (!navigator.geolocation) {
            if (isStartup) {
                fetchWeatherData(DEFAULT_LAT, DEFAULT_LON, DEFAULT_CITY, DEFAULT_COUNTRY, DEFAULT_TIMEZONE);
            } else {
                alert("Geolocation is not supported by your browser");
            }
            return;
        }

        showLoading();
        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const lat = position.coords.latitude;
                const lon = position.coords.longitude;
                
                // Try reverse geocoding using Nominatim (free, no key)
                let name = "Current Location";
                let country = "";
                try {
                    const geoRes = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`);
                    if (geoRes.ok) {
                        const geoData = await geoRes.json();
                        name = geoData.address.city || geoData.address.town || geoData.address.village || geoData.address.suburb || "My Location";
                        country = geoData.address.country_code ? geoData.address.country_code.toUpperCase() : "";
                    }
                } catch (e) {
                    console.log("Reverse geocoding failed, using fallback labels", e);
                }
                
                fetchWeatherData(lat, lon, name, country, "auto");
            },
            (error) => {
                hideLoading();
                
                let msg = "Unable to retrieve your location.";
                if (error.code === error.PERMISSION_DENIED) {
                    msg = "Location permission is off or blocked. Please allow location access in your browser settings to show local weather.";
                } else if (error.code === error.POSITION_UNAVAILABLE) {
                    msg = "Device location is turned off or unavailable. Please turn on your device's location services (GPS) to show local weather.";
                } else if (error.code === error.TIMEOUT) {
                    msg = "Location request timed out.";
                }

                if (isStartup) {
                    alert(`${msg}\n\nLoading fallback weather for Paris.`);
                    fetchWeatherData(DEFAULT_LAT, DEFAULT_LON, DEFAULT_CITY, DEFAULT_COUNTRY, DEFAULT_TIMEZONE);
                } else {
                    alert(msg);
                }
            },
            { enableHighAccuracy: true, timeout: 6000, maximumAge: 0 }
        );
    }

    /* --- SKIES READER: DATA ACQUISITION & RENDER --- */
    async function fetchWeatherData(lat, lon, name, country, timezone) {
        showLoading();
        try {
            const response = await fetch(`/api/weather?lat=${lat}&lon=${lon}&timezone=${timezone}`);
            if (!response.ok) throw new Error("Skies system returned an error");
            const data = await response.json();
            
            updateWeatherDashboard(data, name, country);
        } catch (err) {
            console.error("Skies database read failed:", err);
            alert("Weather read failed. Skies might be offline.");
        } finally {
            hideLoading();
        }
    }

    function updateWeatherDashboard(data, name, country) {
        const current = data.current;
        const daily = data.daily;
        const hourly = data.hourly;
        const insights = data.insights;
        const isDay = current.is_day === 1;

        // Set global body theme class
        updateGlobalTheme(current.weather_code, isDay);

        // Core Labels
        cityName.textContent = name;
        if (country) {
            countryCode.textContent = country;
            countryCode.style.display = "inline-block";
        } else {
            countryCode.style.display = "none";
        }
        
        weatherBadge.textContent = isDay ? "Day" : "Night";
        weatherBadge.style.background = isDay ? "rgba(251, 191, 36, 0.15)" : "rgba(99, 102, 241, 0.15)";
        weatherBadge.style.borderColor = isDay ? "var(--warning)" : "var(--accent)";

        // Temperature & Conditions
        currentTemp.textContent = Math.round(current.temperature_2m);
        weatherDescription.textContent = insights.summary;
        feelsLike.textContent = `${Math.round(current.apparent_temperature)}°C`;
        humidity.textContent = `${Math.round(current.relative_humidity_2m)}%`;
        windSpeed.textContent = `${Math.round(current.wind_speed_10m)} km/h`;

        // Format and render Local Time
        const utcDate = new Date();
        const localTimeStr = utcDate.toLocaleTimeString("en-US", {
            timeZone: data.timezone,
            weekday: 'long',
            hour: '2-digit',
            minute: '2-digit'
        });
        localTime.textContent = localTimeStr;

        // Render Animated SVG Icon
        weatherSvgIcon.innerHTML = getWeatherSVG(current.weather_code, isDay);

        // Custom Weather Recommendations
        insightActivity.textContent = insights.activity_recommendation;
        insightClothing.textContent = insights.clothing_tip;
        insightUv.textContent = insights.uv_tip;
        insightAdvisory.textContent = insights.health_alert || "None. Favorable conditions.";
        
        if (insights.umbrella_needed) {
            rainIndicatorBanner.classList.remove("hidden");
        } else {
            rainIndicatorBanner.classList.add("hidden");
        }

        // Atmospheric Metrics
        metricPressure.textContent = `${Math.round(current.pressure_msl)} hPa`;
        metricClouds.textContent = `${Math.round(current.cloud_cover)}%`;
        
        const sunriseTime = new Date(daily.sunrise[0]).toLocaleTimeString("en-US", {
            timeZone: data.timezone,
            hour: '2-digit',
            minute: '2-digit'
        });
        const sunsetTime = new Date(daily.sunset[0]).toLocaleTimeString("en-US", {
            timeZone: data.timezone,
            hour: '2-digit',
            minute: '2-digit'
        });
        metricSunrise.textContent = sunriseTime;
        metricSunset.textContent = sunsetTime;

        // Render 7-Day Forecast Grid
        renderWeeklyOutlook(daily, data.timezone);

        // Render Hourly Trend Chart
        renderHourlyChart(hourly, data.timezone);
    }

    /* --- DYNAMIC THEME SYSTEM INJECTOR --- */
    function updateGlobalTheme(code, isDay) {
        document.body.className = ""; // clear all themes
        
        if (code === 0 || code === 1) {
            document.body.classList.add(isDay ? "theme-sunny" : "theme-default");
        } else if (code === 2 || code === 3 || code === 45 || code === 48) {
            document.body.classList.add("theme-cloudy");
        } else if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) {
            document.body.classList.add("theme-rainy");
        } else if ([71, 73, 75, 77, 85, 86].includes(code)) {
            document.body.classList.add("theme-snowy");
        } else if ([95, 96, 99].includes(code)) {
            document.body.classList.add("theme-thunder");
        } else {
            document.body.classList.add("theme-default");
        }
    }

    /* --- WEEKLY OUTLOOK GENERATOR --- */
    function renderWeeklyOutlook(daily, timezone) {
        weeklyForecastContainer.innerHTML = "";
        
        const days = daily.time;
        for (let i = 0; i < days.length; i++) {
            const dateObj = new Date(days[i]);
            const dayName = dateObj.toLocaleDateString("en-US", { weekday: 'short', timeZone: timezone });
            const dayDate = dateObj.toLocaleDateString("en-US", { month: 'short', day: 'numeric', timeZone: timezone });
            
            const maxTemp = Math.round(daily.temperature_2m_max[i]);
            const minTemp = Math.round(daily.temperature_2m_min[i]);
            const code = daily.weather_code[i];
            const rainProb = daily.precipitation_probability_max ? daily.precipitation_probability_max[i] : 0;

            const dayCard = document.createElement("div");
            dayCard.className = "day-card";
            
            dayCard.innerHTML = `
                <span class="day-name">${dayName}</span>
                <span class="day-date">${dayDate}</span>
                <div class="icon-container">
                    <div class="weather-art">${getWeatherSVG(code, true, true)}</div>
                </div>
                <div class="day-temps">
                    <span class="day-temp-max">${maxTemp}°</span>
                    <span class="day-temp-min">${minTemp}°</span>
                </div>
                ${rainProb > 20 ? `<span class="day-rain-prob">💧 ${rainProb}%</span>` : ''}
            `;
            
            weeklyForecastContainer.appendChild(dayCard);
        }
    }

    /* --- CHART RENDERING (CHART.JS INTERACTIVITY) --- */
    function renderHourlyChart(hourly, timezone) {
        const ctx = document.getElementById("hourly-chart").getContext("2d");
        
        // Extract next 24 data points
        const times = hourly.time.slice(0, 24);
        const temps = hourly.temperature_2m.slice(0, 24);
        const rainProbs = hourly.precipitation_probability.slice(0, 24);

        // Format labels (Hours only: e.g., "16:00")
        const labels = times.map(t => {
            const date = new Date(t);
            return date.toLocaleTimeString("en-US", { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: timezone });
        });

        // Destroy previous chart if initialized
        if (hourlyChartInstance) {
            hourlyChartInstance.destroy();
        }

        // Get matching accent color based on theme
        const computedStyle = getComputedStyle(document.documentElement);
        const accentColor = computedStyle.getPropertyValue("--accent").trim() || "#818cf8";
        const infoColor = computedStyle.getPropertyValue("--info").trim() || "#38bdf8";

        // Create gradient fill underneath temperature
        const gradient = ctx.createLinearGradient(0, 0, 0, 150);
        gradient.addColorStop(0, accentColor + "33"); // 20% opacity
        gradient.addColorStop(1, accentColor + "00"); // 0% opacity

        hourlyChartInstance = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [
                    {
                        label: 'Temp (°C)',
                        data: temps,
                        borderColor: accentColor,
                        borderWidth: 2.5,
                        backgroundColor: gradient,
                        fill: true,
                        tension: 0.4,
                        yAxisID: 'y',
                        pointRadius: 0,
                        pointHoverRadius: 5,
                        pointHoverBackgroundColor: "#fff",
                        pointHoverBorderColor: accentColor,
                    },
                    {
                        label: 'Rain Prob (%)',
                        data: rainProbs,
                        borderColor: infoColor + "66", // Semi-transparent sky blue
                        borderWidth: 1.5,
                        borderDash: [4, 4],
                        backgroundColor: 'transparent',
                        fill: false,
                        tension: 0.3,
                        yAxisID: 'yRain',
                        pointRadius: 0,
                        pointHoverRadius: 3,
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        mode: 'index',
                        intersect: false,
                        backgroundColor: 'rgba(15, 17, 28, 0.95)',
                        titleColor: '#fff',
                        bodyColor: '#cbd5e1',
                        borderColor: 'rgba(255,255,255,0.08)',
                        borderWidth: 1,
                        padding: 10,
                        cornerRadius: 8,
                        titleFont: {
                            family: 'Outfit',
                            weight: '600'
                        },
                        bodyFont: {
                            family: 'Inter'
                        }
                    }
                },
                scales: {
                    x: {
                        grid: {
                            display: false
                        },
                        ticks: {
                            color: '#64748b',
                            font: {
                                size: 10,
                                family: 'Inter'
                            },
                            maxTicksLimit: 8
                        },
                        border: {
                            display: false
                        }
                    },
                    y: {
                        position: 'left',
                        grid: {
                            color: 'rgba(255, 255, 255, 0.04)',
                            drawTicks: false
                        },
                        ticks: {
                            color: '#94a3b8',
                            font: {
                                size: 10,
                                family: 'Inter'
                            },
                            callback: function(value) {
                                return value + '°';
                            }
                        },
                        border: {
                            display: false
                        }
                    },
                    yRain: {
                        position: 'right',
                        grid: {
                            display: false
                        },
                        min: 0,
                        max: 100,
                        ticks: {
                            color: '#475569',
                            font: {
                                size: 9,
                                family: 'Inter'
                            },
                            callback: function(value) {
                                return value + '%';
                            }
                        },
                        border: {
                            display: false
                        }
                    }
                }
            }
        });
    }

    /* --- PREMIUM WEATHER CUSTOM SVG GENERATOR --- */
    function getWeatherSVG(code, isDay = true, isMini = false) {
        // Sizes
        const viewBox = "0 0 100 100";
        
        // Sunny/Clear
        if (code === 0 || code === 1) {
            if (isDay) {
                return `
                <svg viewBox="${viewBox}">
                    <defs>
                        <radialGradient id="sun" cx="50%" cy="50%" r="50%">
                            <stop offset="0%" stop-color="#FFE042"/>
                            <stop offset="100%" stop-color="#F59E0B"/>
                        </radialGradient>
                    </defs>
                    <circle class="anim-spin" cx="50" cy="50" r="22" fill="url(#sun)" />
                    <!-- Sun rays -->
                    <g class="anim-spin" style="transform-origin: 50px 50px;">
                        <line x1="50" y1="12" x2="50" y2="20" stroke="#F59E0B" stroke-width="4.5" stroke-linecap="round" />
                        <line x1="50" y1="80" x2="50" y2="88" stroke="#F59E0B" stroke-width="4.5" stroke-linecap="round" />
                        <line x1="12" y1="50" x2="20" y2="50" stroke="#F59E0B" stroke-width="4.5" stroke-linecap="round" />
                        <line x1="80" y1="50" x2="88" y2="50" stroke="#F59E0B" stroke-width="4.5" stroke-linecap="round" />
                        <line x1="23.2" y1="23.2" x2="28.8" y2="28.8" stroke="#F59E0B" stroke-width="4.5" stroke-linecap="round" />
                        <line x1="71.2" y1="71.2" x2="76.8" y2="76.8" stroke="#F59E0B" stroke-width="4.5" stroke-linecap="round" />
                        <line x1="76.8" y1="23.2" x2="71.2" y2="28.8" stroke="#F59E0B" stroke-width="4.5" stroke-linecap="round" />
                        <line x1="28.8" y1="71.2" x2="23.2" y2="76.8" stroke="#F59E0B" stroke-width="4.5" stroke-linecap="round" />
                    </g>
                </svg>`;
            } else {
                return `
                <svg viewBox="${viewBox}">
                    <defs>
                        <linearGradient id="moon" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stop-color="#E2E8F0"/>
                            <stop offset="100%" stop-color="#94A3B8"/>
                        </linearGradient>
                    </defs>
                    <path class="anim-float" d="M38,62 C51.25,62 62,51.25 62,38 C62,31.7 59.5,26 55.5,21.5 C68.3,25.2 78,37.3 78,51.5 C78,68.9 63.9,83 46.5,83 C32.3,83 20.2,73.3 16.5,60.5 C21,64.5 26.7,67 33,67" fill="url(#moon)" />
                    <!-- Little stars -->
                    <circle cx="20" cy="25" r="1.5" fill="#fff" opacity="0.8" />
                    <circle cx="75" cy="18" r="1.5" fill="#fff" opacity="0.6" />
                    <circle cx="85" cy="45" r="1" fill="#fff" opacity="0.5" />
                </svg>`;
            }
        }
        
        // Partly Cloudy
        if (code === 2) {
            const sunColor = isDay ? "url(#sun)" : "url(#moon)";
            const baseCircle = isDay ? `<circle class="anim-spin" cx="35" cy="42" r="15" fill="${sunColor}" />` : `<path class="anim-float" d="M26,50 C32,50 38,44 38,37 C38,32.5 36,28 32,25.5 C40,28 46,36 46,45 C46,55 37,63 26,63 C18,63 11,57 9,49.5 C12,51.5 15.5,52.5 19.5,52.5" fill="${sunColor}" />`;
            return `
            <svg viewBox="${viewBox}">
                <defs>
                    <radialGradient id="sun" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stop-color="#FFE042"/>
                        <stop offset="100%" stop-color="#F59E0B"/>
                    </radialGradient>
                    <linearGradient id="moon" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="#E2E8F0"/>
                        <stop offset="100%" stop-color="#94A3B8"/>
                    </linearGradient>
                    <linearGradient id="cloud-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stop-color="#FFFFFF"/>
                        <stop offset="100%" stop-color="#CBD5E1"/>
                    </linearGradient>
                </defs>
                ${baseCircle}
                <path class="anim-float" d="M46.5,70 C41.25,70 37,65.75 37,60.5 C37,59 37.3,57.5 38,56.2 C35,55 33,52 33,48.5 C33,43.8 36.8,40 41.5,40 C43,40 44.5,40.4 45.8,41.2 C48.2,36.5 53.2,33.5 59,33.5 C67.5,33.5 74.5,40.5 74.5,49 C74.5,49.5 74.5,50 74.4,50.5 C77.5,51.5 80,54.5 80,58 C80,62.5 76.5,66 72,66 C71.5,66 71,66 70.5,65.9 C67.8,68.4 64,70 60,70 L46.5,70 Z" fill="url(#cloud-grad)" filter="drop-shadow(0 2px 6px rgba(0,0,0,0.15))" />
            </svg>`;
        }
        
        // Cloudy/Overcast / Fog
        if (code === 3 || code === 45 || code === 48) {
            return `
            <svg viewBox="${viewBox}">
                <defs>
                    <linearGradient id="cloud-grad-1" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stop-color="#FFFFFF"/>
                        <stop offset="100%" stop-color="#CBD5E1"/>
                    </linearGradient>
                    <linearGradient id="cloud-grad-2" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stop-color="#E2E8F0"/>
                        <stop offset="100%" stop-color="#94A3B8"/>
                    </linearGradient>
                </defs>
                <!-- Back Cloud -->
                <path class="anim-float" style="animation-duration: 7s;" d="M36,65 C32,65 29,62 29,58 C29,57 29.2,56 29.6,55 C27.5,54 26,52 26,49 C26,45.5 29,42.5 32.5,42.5 C33.5,42.5 34.5,42.8 35.5,43.2 C37.5,39 41.5,36.5 46.5,36.5 C53.5,36.5 59.5,42.5 59.5,49.5 C59.5,50 59.5,50.5 59.4,51 C61.8,51.8 63.5,54 63.5,57 C63.5,61 60.5,64 56.5,64 C56,64 55.5,64 55,63.9 C53,64.6 51,65 49,65 Z" fill="url(#cloud-grad-2)" opacity="0.8" />
                <!-- Front Cloud -->
                <path class="anim-float" d="M46.5,75 C41.25,75 37,70.75 37,65.5 C37,64 37.3,62.5 38,61.2 C35,60 33,57 33,53.5 C33,48.8 36.8,45 41.5,45 C43,45 44.5,45.4 45.8,46.2 C48.2,41.5 53.2,38.5 59,38.5 C67.5,38.5 74.5,45.5 74.5,54 C74.5,54.5 74.5,55 74.4,55.5 C77.5,56.5 80,59.5 80,63 C80,67.5 76.5,71 72,71 L46.5,75 Z" fill="url(#cloud-grad-1)" filter="drop-shadow(0 4px 10px rgba(0,0,0,0.2))" />
            </svg>`;
        }

        // Rain/Drizzle (includes slight, moderate, heavy, rain showers)
        if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) {
            const extraDrops = code >= 63 ? `
                <line class="anim-rain-3" x1="58" y1="68" x2="52" y2="82" stroke="#38BDF8" stroke-width="3" stroke-linecap="round" />
                <line class="anim-rain-2" x1="68" y1="68" x2="62" y2="82" stroke="#38BDF8" stroke-width="3" stroke-linecap="round" />
            ` : '';
            return `
            <svg viewBox="${viewBox}">
                <defs>
                    <linearGradient id="storm-cloud" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stop-color="#94A3B8"/>
                        <stop offset="100%" stop-color="#475569"/>
                    </linearGradient>
                </defs>
                <path class="anim-float" d="M46.5,65 C41.25,65 37,60.75 37,55.5 C37,54 37.3,52.5 38,51.2 C35,50 33,47 33,43.5 C33,38.8 36.8,35 41.5,35 C43,35 44.5,35.4 45.8,36.2 C48.2,31.5 53.2,28.5 59,28.5 C67.5,28.5 74.5,35.5 74.5,44 C74.5,44.5 74.5,45 74.4,45.5 C77.5,46.5 80,49.5 80,53 C80,57.5 76.5,61 72,61 L46.5,65 Z" fill="url(#storm-cloud)" filter="drop-shadow(0 4px 10px rgba(0,0,0,0.25))" />
                <!-- Rain Drops -->
                <line class="anim-rain-1" x1="42" y1="68" x2="36" y2="82" stroke="#38BDF8" stroke-width="3" stroke-linecap="round" />
                <line class="anim-rain-2" x1="50" y1="68" x2="44" y2="82" stroke="#38BDF8" stroke-width="3" stroke-linecap="round" />
                ${extraDrops}
            </svg>`;
        }

        // Snowy/Snow Showers
        if ([71, 73, 75, 77, 85, 86].includes(code)) {
            return `
            <svg viewBox="${viewBox}">
                <defs>
                    <linearGradient id="snow-cloud" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stop-color="#E2E8F0"/>
                        <stop offset="100%" stop-color="#94A3B8"/>
                    </linearGradient>
                </defs>
                <path class="anim-float" d="M46.5,65 C41.25,65 37,60.75 37,55.5 C37,54 37.3,52.5 38,51.2 C35,50 33,47 33,43.5 C33,38.8 36.8,35 41.5,35 C43,35 44.5,35.4 45.8,36.2 C48.2,31.5 53.2,28.5 59,28.5 C67.5,28.5 74.5,35.5 74.5,44 C74.5,44.5 74.5,45 74.4,45.5 C77.5,46.5 80,49.5 80,53 C80,57.5 76.5,61 72,61 L46.5,65 Z" fill="url(#snow-cloud)" filter="drop-shadow(0 4px 10px rgba(0,0,0,0.15))" />
                <!-- Snowflakes -->
                <circle class="anim-snow-1" cx="42" cy="74" r="2.5" fill="#E2E8F0" />
                <circle class="anim-snow-2" cx="54" cy="76" r="2" fill="#E2E8F0" />
                <circle class="anim-snow-3" cx="66" cy="73" r="2.5" fill="#E2E8F0" />
            </svg>`;
        }

        // Thunderstorm
        if ([95, 96, 99].includes(code)) {
            return `
            <svg viewBox="${viewBox}">
                <defs>
                    <linearGradient id="thunder-cloud" x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stop-color="#475569"/>
                        <stop offset="100%" stop-color="#1E293B"/>
                    </linearGradient>
                </defs>
                <path class="anim-float" d="M46.5,65 C41.25,65 37,60.75 37,55.5 C37,54 37.3,52.5 38,51.2 C35,50 33,47 33,43.5 C33,38.8 36.8,35 41.5,35 C43,35 44.5,35.4 45.8,36.2 C48.2,31.5 53.2,28.5 59,28.5 C67.5,28.5 74.5,35.5 74.5,44 C74.5,44.5 74.5,45 74.4,45.5 C77.5,46.5 80,49.5 80,53 C80,57.5 76.5,61 72,61 L46.5,65 Z" fill="url(#thunder-cloud)" filter="drop-shadow(0 4px 10px rgba(0,0,0,0.35))" />
                <!-- Lightning Bolt -->
                <path class="anim-lightning" d="M48,63 L41,75 L47,75 L43,87 L56,73 L49,73 Z" fill="#FBBF24" filter="drop-shadow(0 0 6px rgba(251,191,36,0.6))" />
            </svg>`;
        }

        // Fallback Sunny
        return `
        <svg viewBox="${viewBox}">
            <circle cx="50" cy="50" r="20" fill="#fbbf24" />
        </svg>`;
    }

    /* --- LOADER UTILITIES --- */
    function showLoading() {
        loadingOverlay.classList.remove("hidden");
    }

    function hideLoading() {
        loadingOverlay.classList.add("hidden");
    }
});
