const CONFIG = {
    API_KEY: 'edce9eb0ab6e8b75341fc7b27511ef2d',
    BASE_URL: 'https://api.openweathermap.org/data/2.5'
};

const WeatherStore = {
    state: {
        data: [],
        currentTab: 'temp',
        currentDayIndex: 0,
        cityTimezoneOffset: 0,
        savedCities: []
    },
    init() {
        try {
            this.state.savedCities = JSON.parse(localStorage.getItem('savedCitiesApp') || '[]');
        } catch (e) {
            this.state.savedCities = [];
        }
    },
    getState() { return this.state; },
    update(updates) {
        this.state = { ...this.state, ...updates };
    },
    addSavedCity(city) {
        if (!this.state.savedCities.includes(city)) {
            const newCities = [city, ...this.state.savedCities].slice(0, 5); 
            this.update({ savedCities: newCities });
            try { localStorage.setItem('savedCitiesApp', JSON.stringify(newCities)); } catch (e) {}
        }
    },
    removeSavedCity(city) {
        const newCities = this.state.savedCities.filter(c => c !== city);
        this.update({ savedCities: newCities });
        try { localStorage.setItem('savedCitiesApp', JSON.stringify(newCities)); } catch (e) {}
    }
};

WeatherStore.init();

const WeatherAPI = {
    async fetchWeatherByUrl(url) {
        try {
            const res = await fetch(url);
            const data = await res.json();

            if (!res.ok) {
                if (res.status === 404) throw new Error("Local não encontrado. Verifique o nome.");
                if (res.status === 401) throw new Error("Erro de autenticação da API. Verifique a chave.");
                if (res.status >= 500) throw new Error("Serviço de clima indisponível no momento.");
                throw new Error(data.message || "Erro desconhecido ao buscar dados.");
            }
            return data;
        } catch (err) {
            if (err.message === "Failed to fetch") throw new Error("Sem conexão com a internet.");
            throw err;
        }
    },

    async getWeather(queryStr) {
        const urlCurrent = `${CONFIG.BASE_URL}/weather?q=${encodeURIComponent(queryStr)}&appid=${CONFIG.API_KEY}&units=metric&lang=pt_br`;
        const currentData = await this.fetchWeatherByUrl(urlCurrent);

        const { lat, lon } = currentData.coord;
        const urlForecast = `${CONFIG.BASE_URL}/forecast?lat=${lat}&lon=${lon}&appid=${CONFIG.API_KEY}&units=metric&lang=pt_br`;
        const forecastData = await this.fetchWeatherByUrl(urlForecast);

        return { currentData, forecastData };
    },

    async getWeatherByCoords(lat, lon) {
        const urlCurrent = `${CONFIG.BASE_URL}/weather?lat=${lat}&lon=${lon}&appid=${CONFIG.API_KEY}&units=metric&lang=pt_br`;
        const currentData = await this.fetchWeatherByUrl(urlCurrent);

        const urlForecast = `${CONFIG.BASE_URL}/forecast?lat=${lat}&lon=${lon}&appid=${CONFIG.API_KEY}&units=metric&lang=pt_br`;
        const forecastData = await this.fetchWeatherByUrl(urlForecast);

        return { currentData, forecastData };
    },

    async geocodeAutocomplete(query) {
        try {
            const res = await fetch(`https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(query)}&limit=5&appid=${CONFIG.API_KEY}`);
            return await res.json();
        } catch (e) {
            return [];
        }
    }
};

const WeatherUI = {
    elements: {
        loading: document.getElementById('loading-overlay'),
        error: document.getElementById('error-msg'),
        searchArea: document.getElementById('search-area'),
        cityInput: document.getElementById('city-input'),
        autoList: document.getElementById('autocomplete-list'),
        widget: document.getElementById('main-widget'),
        rainContainer: document.getElementById('rain-container'),
        body: document.body
    },

    setLoading(isLoading, type = 'global') {
        if (type === 'global') {
            isLoading ? this.elements.loading.classList.add('active') : this.elements.loading.classList.remove('active');
        } else if (type === 'widget' && this.elements.widget) {
            isLoading ? this.elements.widget.classList.add('skeleton-loading') : this.elements.widget.classList.remove('skeleton-loading');
        }
    },

    showError(msg) {
        this.elements.error.innerText = msg;
        this.elements.error.style.display = 'block';
        
        if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
        setTimeout(() => this.elements.error.style.display = 'none', 5000);
    },

    toggleSearch() {
        this.elements.searchArea.classList.toggle('active');
        if (this.elements.searchArea.classList.contains('active')) {
            this.elements.cityInput.focus();
            this.elements.cityInput.select(); 
            this.renderSavedCities();
        }
    },

    hideSearch() {
        this.elements.searchArea.classList.remove('active');
        this.elements.autoList.style.display = 'none';
        this.elements.cityInput.value = '';
    },

    renderSavedCities() {
        const { savedCities } = WeatherStore.getState();

        if (savedCities.length > 0 && !this.elements.cityInput.value) {
            this.elements.autoList.innerHTML = '<div class="autocomplete-header" style="font-size:0.8rem; padding: 5px 10px; color: #888;">Buscas Recentes</div>';

            savedCities.forEach(city => {
                const div = document.createElement('div');
                div.className = 'autocomplete-item';
                div.style.display = 'flex';
                div.style.justifyContent = 'space-between';
                div.style.alignItems = 'center';
                div.tabIndex = 0; 

                div.innerHTML = `
                    <span class="city-text" style="flex: 1; cursor: pointer;"><i class="bi bi-clock-history"></i> ${city}</span>
                    <i class="bi bi-trash remove-history-btn" style="color: #ff6b6b; cursor: pointer; padding: 5px; font-size: 1rem;" title="Remover do histórico" tabindex="0"></i>
                `;

                const onSelect = () => {
                    WeatherApp.loadWeather(city);
                    this.hideSearch();
                };

                const onRemove = (e) => {
                    e.stopPropagation();
                    WeatherStore.removeSavedCity(city);
                    this.renderSavedCities();
                };

                div.querySelector('.city-text').onclick = onSelect;
                div.querySelector('.remove-history-btn').onclick = onRemove;

                div.onkeydown = (e) => { if (e.key === 'Enter') onSelect(); };
                div.querySelector('.remove-history-btn').onkeydown = (e) => { if (e.key === 'Enter') onRemove(e); };

                this.elements.autoList.appendChild(div);
            });
            this.elements.autoList.style.display = 'block';
        } else {
            this.elements.autoList.style.display = 'none';
        }
    },

    renderAutocomplete(results, onSelectCallback) {
        this.elements.autoList.innerHTML = '';
        if (results.length === 0) {
            this.elements.autoList.style.display = 'none';
            return;
        }

        results.forEach(item => {
            const div = document.createElement('div');
            div.className = 'autocomplete-item';
            div.tabIndex = 0; 
            const fullName = `${item.name}, ${item.country}`;
            div.innerText = `${item.name}, ${item.state ? item.state + ', ' : ''}${item.country}`;

            const action = () => onSelectCallback(fullName);
            div.onclick = action;
            div.onkeydown = (e) => { if (e.key === 'Enter') action(); };

            this.elements.autoList.appendChild(div);
        });
        this.elements.autoList.style.display = 'block';
    },

    updateDynamicColors(temp) {
        this.elements.body.classList.remove('theme-hot', 'theme-cold');
        if (temp > 30) this.elements.body.classList.add('theme-hot');
        else if (temp < 15) this.elements.body.classList.add('theme-cold');
    },

    /* NOVA FUNÇÃO: Isola a verificação do tipo de borda para não modificar o HTML enquanto lê os dados */
    getBorderType(desc) {
        const d = desc.toLowerCase();
        if (d.includes('chuva') || d.includes('tempestade') || d.includes('trovoada') || d.includes('garoa') || d.includes('forte')) return 'storm';
        if (d.includes('nuvem') || d.includes('nublado') || d.includes('névoa')) return 'cloudy';
        return 'sun';
    },

    /* ATUALIZADA: Agora recebe a descrição e usa a função acima */
    updateWidgetBorder(desc) {
        const type = this.getBorderType(desc);
        this.elements.widget.classList.remove('border-sun', 'border-cloudy', 'border-storm');
        if (window.innerWidth > 600) this.elements.widget.classList.add('border-' + type);
        this.toggleRainAnimation(type);
        return type;
    },

    toggleRainAnimation(type) {
        this.elements.rainContainer.innerHTML = '';
        if (type === 'storm') {
            this.elements.rainContainer.style.display = 'block';
            const dropCount = window.innerWidth <= 600 ? 20 : 60; 
            for (let i = 0; i < dropCount; i++) {
                const drop = document.createElement('div');
                drop.className = 'drop';
                drop.style.left = Math.random() * 100 + '%';
                drop.style.animationDuration = (Math.random() * 0.5 + 0.4) + 's';
                drop.style.animationDelay = Math.random() * 2 + 's';
                this.elements.rainContainer.appendChild(drop);
            }
        } else {
            this.elements.rainContainer.style.display = 'none';
        }
    },

    getModernIcon(owmIcon, cityTimezoneOffset, dtUnix, sunriseUnix, sunsetUnix) {
        let isNight = false;

        if (dtUnix && sunriseUnix && sunsetUnix) {
            const mod = (n, m) => ((n % m) + m) % m;
            const daySec = 86400; 

            const localDt = mod(dtUnix + cityTimezoneOffset, daySec);
            const localSunrise = mod(sunriseUnix + cityTimezoneOffset, daySec);
            const localSunset = mod(sunsetUnix + cityTimezoneOffset, daySec);

            isNight = localDt < localSunrise || localDt > localSunset;
        } else {
            const now = new Date();
            const utcTime = now.getTime() + (now.getTimezoneOffset() * 60000);
            const cityTime = new Date(utcTime + (1000 * cityTimezoneOffset));
            const hour = cityTime.getHours();
            isNight = hour < 6 || hour >= 18;
        }

        const iconBase = owmIcon.substring(0, 2);

        const iconMap = {
            '01': isNight ? 'clear-night' : 'clear-day',
            '02': isNight ? 'partly-cloudy-night' : 'partly-cloudy-day',
            '03': 'cloudy',
            '04': 'overcast',
            '09': 'rain',
            '10': isNight ? 'partly-cloudy-night-rain' : 'partly-cloudy-day-rain',
            '11': 'thunderstorms',
            '13': 'snow',
            '50': 'mist'
        };
        const iconName = iconMap[iconBase] || 'not-available';
        return `https://cdn.jsdelivr.net/gh/basmilius/weather-icons/production/fill/all/${iconName}.svg`;
    },

    generateCharts(type, data, minTemp) {
        const { arr, hours, degArr } = data;
        const xAxis = `<div class="x-axis">${hours.map(h => `<span>${h}</span>`).join('')}</div>`;

        if (type === 'temp') {
            const points = arr.map((v, i) => `${i * 100 + 50},${100 - (v - minTemp) * 5}`).join(' ');
            return `<div style="width:100%; overflow-x: auto; padding-bottom: 10px;">
                        <div style="position:relative;height:120px; min-width: 400px;">
                            <svg viewBox="0 0 800 120" preserveAspectRatio="none" style="width:100%;height:100%;">
                                <path class="chart-fill" d="M 50,120 ${arr.map((v,i)=>`L ${i*100+50},${100-(v-minTemp)*5}`).join(' ')} L 750,120 Z"></path>
                                <path class="chart-line" d="M 50,${100-(arr[0]-minTemp)*5} ${points}"></path>
                            </svg>
                        </div>${xAxis}
                    </div>`;
        } 
        else if (type === 'rain') {
            const bars = arr.map((v, i) => {
                const scaledH = (v / 100) * 85; 
                const h = Math.max(scaledH, 2); 
                const yPos = 100 - h;
                const safeTextY = Math.max(yPos - 5, 12); 
                return `<rect x="${i * 100 + 35}" y="0" width="30" height="100" fill="rgba(150,150,150,0.05)" rx="3"></rect>
                        <rect x="${i * 100 + 35}" y="${yPos}" width="30" height="${h}" class="bar-rain" rx="4"></rect>
                        <text x="${i * 100 + 50}" y="${safeTextY}" text-anchor="middle" font-size="11" font-weight="bold" fill="#4285f4">${v}%</text>`;
            }).join('');
            return `<div style="width:100%; overflow-x: auto; padding-bottom: 10px;">
                        <div style="height:120px; padding-top: 20px; min-width: 400px;">
                            <svg viewBox="0 0 800 140" preserveAspectRatio="none" style="width:100%; height:100%; overflow:visible;">${bars}</svg>
                        </div>${xAxis}
                    </div>`;
        } 
        else if (type === 'wind') {
            const arrows = arr.map((v, i) => `<div style="width:12.5%;text-align:center; min-width: 50px;"><span style="font-size:10px; font-weight:bold;">${v}km/h</span><br><i class="bi bi-arrow-up" style="display:inline-block; font-size:1.2rem; transition: transform 0.5s ease; transform:rotate(${degArr[i]}deg)"></i></div>`).join('');
            return `<div style="width:100%; overflow-x: auto;">
                        <div style="display:flex;height:100px;align-items:center; justify-content: space-around; min-width: 400px;">${arrows}</div>${xAxis}
                    </div>`;
        }
    }
};

const WeatherApp = {
    clockInterval: null,

    init() {
        this.bindEvents();
        document.body.classList.add('dark-theme');

        if ("Notification" in window && Notification.permission === "default") {
            try {
                if (!localStorage.getItem('notifPromptAnswered')) {
                    setTimeout(() => {
                        localStorage.setItem('notifPromptAnswered', 'true');
                        Notification.requestPermission().then(permission => {
                            if (permission === "granted") {
                                const { data } = WeatherStore.getState();
                                if (data && data.length > 0) {
                                    this.checkExtremeWeatherAlert(data[0]);
                                }
                            }
                        });
                    }, 5000);
                }
            } catch(e) {}
        }

        const { savedCities } = WeatherStore.getState();
        const initialCity = savedCities.length > 0 ? savedCities[0] : 'Salvador, BA';

        if (navigator.permissions) {
            navigator.permissions.query({ name: 'geolocation' }).then(res => {
                if (res.state === 'granted') {
                    this._fetchPosition(true); 
                } else {
                    this.loadWeather(initialCity, false, true); 
                    try {
                        if (!localStorage.getItem('geoPromptAnswered')) {
                            setTimeout(() => this.requestGeolocation(false), 2000);
                        }
                    } catch(e) {}
                }
            });
        } else {
            this.loadWeather(initialCity, false, true);
        }

        setInterval(() => {
            const currentSaved = WeatherStore.getState().savedCities[0] || 'Salvador, BA';
            this.loadWeather(currentSaved, true);
        }, 300000);

        window.addEventListener('resize', () => {
            clearTimeout(this.resizeTimer);
            this.resizeTimer = setTimeout(() => this.animateChartTransition(), 200);
        });
    },

    bindEvents() {
        document.getElementById('toggle-search-btn').onclick = (e) => { e.preventDefault(); WeatherUI.toggleSearch(); };

        document.querySelectorAll('.tab').forEach(t => {
            t.onclick = (e) => {
                if (navigator.vibrate) navigator.vibrate(30);

                document.querySelectorAll('.tab').forEach(el => { el.classList.remove('active'); el.setAttribute('aria-selected', 'false'); });
                e.target.classList.add('active');
                e.target.setAttribute('aria-selected', 'true');
                WeatherStore.update({ currentTab: e.target.dataset.tab });
                this.animateChartTransition();
            };
        });

        const cityInput = document.getElementById('city-input');
        let timeout = null;
        cityInput.oninput = (e) => {
            clearTimeout(timeout);
            const val = e.target.value.trim();
            if (val.length === 0) { WeatherUI.renderSavedCities(); return; }
            if (val.length < 3) { WeatherUI.elements.autoList.style.display = 'none'; return; }

            timeout = setTimeout(async () => {
                const results = await WeatherAPI.geocodeAutocomplete(val);
                WeatherUI.renderAutocomplete(results, (selected) => {
                    this.loadWeather(selected);
                    WeatherUI.hideSearch();
                });
            }, 500);
        };

        cityInput.onkeypress = (e) => {
            if (e.key === 'Enter' && cityInput.value) {
                this.loadWeather(cityInput.value);
                WeatherUI.hideSearch();
            }
        };

        document.getElementById('btn-search').onclick = () => {
            if (cityInput.value) { this.loadWeather(cityInput.value); WeatherUI.hideSearch(); }
        };

        document.getElementById('btn-geo').onclick = () => {
            WeatherUI.hideSearch();
            this.requestGeolocation(false);
        };
    },

    requestGeolocation(isInitialLoad = false) {
        if (isInitialLoad) {
            try {
                if (localStorage.getItem('geoPromptAnswered')) {
                    if (navigator.permissions) {
                        navigator.permissions.query({ name: 'geolocation' }).then(res => {
                            if (res.state === 'granted') this._fetchPosition(isInitialLoad);
                        });
                    }
                    return; 
                }
                localStorage.setItem('geoPromptAnswered', 'true');
            } catch(e){}
        }

        this._fetchPosition(isInitialLoad);
    },

    _fetchPosition(isInitialLoad) {
        const loadType = isInitialLoad ? 'global' : 'widget';
        WeatherUI.setLoading(true, loadType);

        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                async (position) => {
                    try {
                        const { currentData, forecastData } = await WeatherAPI.getWeatherByCoords(position.coords.latitude, position.coords.longitude);
                        this.processWeatherData(currentData, forecastData, currentData.name);

                        WeatherStore.addSavedCity(currentData.name);
                        WeatherUI.setLoading(false, loadType);
                    } catch(err) {
                        if (!isInitialLoad) WeatherUI.showError("Erro ao buscar dados do local atual.");

                        if (isInitialLoad) {
                            const initialCity = WeatherStore.getState().savedCities[0] || 'Salvador, BA';
                            this.loadWeather(initialCity, false, true);
                        } else {
                            WeatherUI.setLoading(false, loadType);
                        }
                    }
                },
                (error) => {
                    if (!isInitialLoad) WeatherUI.showError("Permissão de localização negada ou indisponível.");

                    if (isInitialLoad) {
                        const initialCity = WeatherStore.getState().savedCities[0] || 'Salvador, BA';
                        this.loadWeather(initialCity, false, true);
                    } else {
                        WeatherUI.setLoading(false, loadType);
                    }
                },
                { timeout: 10000, maximumAge: 300000 } 
            );
        } else {
            if (!isInitialLoad) WeatherUI.showError("Geolocalização não suportada.");
            if (isInitialLoad) {
                const initialCity = WeatherStore.getState().savedCities[0] || 'Salvador, BA';
                this.loadWeather(initialCity, false, true);
            } else {
                WeatherUI.setLoading(false, loadType);
            }
        }
    },

    async loadWeather(query, isSilentUpdate = false, isInitial = false) {
        if (!isSilentUpdate) WeatherUI.setLoading(true, isInitial ? 'global' : 'widget');
        try {
            const { currentData, forecastData } = await WeatherAPI.getWeather(query);
            this.processWeatherData(currentData, forecastData, query);
            WeatherStore.addSavedCity(query);
        } catch (err) {
            if (!isSilentUpdate) WeatherUI.showError(err.message);
        } finally {
            if (!isSilentUpdate) WeatherUI.setLoading(false, isInitial ? 'global' : 'widget');
        }
    },

    processWeatherData(current, forecast, originalQuery) {
        const diasDaSemana = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
        const newData = [];
        const cityTimezoneOffset = current.timezone;

        WeatherStore.update({ cityTimezoneOffset, currentDayIndex: 0 });
        document.getElementById('city-name').innerText = current.name;

        const daysMap = {};
        forecast.list.forEach(item => {
            const dateObj = new Date((item.dt + cityTimezoneOffset) * 1000);
            const dateKey = `${dateObj.getFullYear()}-${dateObj.getMonth() + 1}-${dateObj.getDate()}`;
            if (!daysMap[dateKey]) daysMap[dateKey] = [];
            daysMap[dateKey].push(item);
        });

        const dates = Object.keys(daysMap).slice(0, 5);
        const forecastSunrise = forecast.city.sunrise;
        const forecastSunset = forecast.city.sunset;

        dates.forEach((dateKey, index) => {
            const dayItems = daysMap[dateKey];
            const dateObj = new Date((dayItems[0].dt + cityTimezoneOffset) * 1000);

            const temps = dayItems.map(item => Math.round(item.main.temp));
            const mainInfo = index > 0 && dayItems.find(i => i.weather[0].icon.includes('d')) ? dayItems.find(i => i.weather[0].icon.includes('d')) : dayItems[Math.floor(dayItems.length / 2)];

            newData.push({
                name: index === 0 ? "Hoje" : diasDaSemana[dateObj.getUTCDay()],
                temp: this.fillData(temps, 8),
                rain: this.fillData(dayItems.map(item => {
                    if (item.rain && item.rain['3h']) return Math.min(100, Math.round(item.rain['3h'] * 20)); 
                    return Math.round((item.pop || 0) * 100);
                }), 8),
                wind: this.fillData(dayItems.map(item => Math.round(item.wind.speed * 3.6)), 8),
                windDeg: this.fillData(dayItems.map(item => item.wind.deg || 0), 8), 
                hours: this.fillData(dayItems.map(item => `${new Date((item.dt + cityTimezoneOffset) * 1000).getHours().toString().padStart(2, '0')}h`), 8, true),
                humidity: dayItems.map(item => item.main.humidity),
                desc: mainInfo.weather[0].description,
                icon: WeatherUI.getModernIcon(mainInfo.weather[0].icon, cityTimezoneOffset, mainInfo.dt, forecastSunrise, forecastSunset), 
                high: Math.max(...temps),
                low: Math.min(...temps),
                /* ATUALIZADA: Usando a nova função puramente lógica para não bagunçar o DOM */
                borderType: WeatherUI.getBorderType(mainInfo.weather[0].description)
            });
        });

        newData[0].currentRealTemp = Math.round(current.main.temp);

        const now = new Date();
        const utcTimeLocal = now.getTime() + (now.getTimezoneOffset() * 60000);
        const cityTimeLocal = new Date(utcTimeLocal + (1000 * cityTimezoneOffset));
        const currentHour = cityTimeLocal.getHours();

        let closestIndex = 0;
        let smallestDiff = 24;

        newData[0].hours.forEach((h, i) => {
            const hour = parseInt(h.replace('h', ''));
            const diff = Math.min(Math.abs(hour - currentHour), 24 - Math.abs(hour - currentHour));
            if (diff < smallestDiff) { smallestDiff = diff; closestIndex = i; }
        });

        newData[0].currentRealRain = newData[0].rain[closestIndex];
        newData[0].currentRealHumidity = current.main.humidity;
        newData[0].currentRealWind = Math.round(current.wind.speed * 3.6);
        newData[0].desc = current.weather[0].description;
        newData[0].icon = WeatherUI.getModernIcon(current.weather[0].icon, cityTimezoneOffset, current.dt, current.sys.sunrise, current.sys.sunset); 

        WeatherStore.update({ data: newData });

        this.checkExtremeWeatherAlert(newData[0]);

        this.renderForecastList();
        this.updateRealTimeView();
        this.animateChartTransition();

        if (this.clockInterval) clearInterval(this.clockInterval);
        this.updateClock();
        this.clockInterval = setInterval(() => this.updateClock(), 1000);
    },

    checkExtremeWeatherAlert(todayData) {
        if ("Notification" in window && Notification.permission === "granted") {
            try {
                if (todayData.currentRealRain > 80 && !sessionStorage.getItem('rainAlertShown')) {
                    new Notification("Alerta de Chuva Forte", {
                        body: `Há uma probabilidade de ${todayData.currentRealRain}% de chuva intensa agora em sua localização selecionada.`,
                        icon: todayData.icon
                    });
                    sessionStorage.setItem('rainAlertShown', 'true');
                }
            } catch(e){}
        }
    },

    fillData(arr, len, isHour = false) {
        while(arr.length < len) {
            if (isHour) {
                let lastHour = arr.length ? parseInt(arr[arr.length - 1].replace('h', '')) : 0;
                arr.push(((lastHour + 3) % 24).toString().padStart(2, '0') + 'h');
            } else arr.push(arr.length ? arr[arr.length - 1] : 0);
        }
        return arr;
    },

    updateRealTimeView() {
        const { data, currentDayIndex } = WeatherStore.getState();
        const base = data[currentDayIndex];
        if (!base) return;

        const isToday = currentDayIndex === 0;

        const tempEl = document.getElementById('current-temp');
        const iconEl = document.getElementById('main-weather-icon');

        tempEl.style.transition = "opacity 0.2s ease, transform 0.2s ease";
        iconEl.style.transition = "opacity 0.2s ease, transform 0.2s ease";
        tempEl.style.opacity = 0;
        tempEl.style.transform = "scale(0.95)";
        iconEl.style.opacity = 0;

        setTimeout(() => {
            const currentDisplayTemp = isToday ? base.currentRealTemp : base.high;
            tempEl.innerText = currentDisplayTemp;
            iconEl.src = base.icon;

            const cityName = document.getElementById('city-name').innerText;
            document.title = `${currentDisplayTemp}°C - ${cityName}`;

            tempEl.style.opacity = 1;
            tempEl.style.transform = "scale(1)";
            iconEl.style.opacity = 1;
        }, 200);

        const maxRain = Math.max(...base.rain);
        let rainText = '';

        if (isToday) {
            const currentRain = base.currentRealRain;
            const isCurrentlyClear = !base.desc.toLowerCase().includes('chuva');
            if (isCurrentlyClear && maxRain > 70) rainText = `Possível chuva mais tarde (${maxRain}%)`;
            else if (currentRain >= 70) rainText = `Alta chance agora (${currentRain}%)`;
            else rainText = `Chance de chuva: ${maxRain}%`;
        } else {
            rainText = `Chance de chuva: ${maxRain}%`;
        }

        document.getElementById('stat-rain').innerText = rainText;
        document.getElementById('stat-humidity').innerText = `Umidade: ${isToday ? base.currentRealHumidity : Math.round(base.humidity.reduce((a,b)=>a+b,0)/base.humidity.length)}%`;
        document.getElementById('stat-wind').innerText = `Vento: ${isToday ? base.currentRealWind : Math.max(...base.wind)} km/h`;
        document.getElementById('weather-desc').innerText = base.desc;

        WeatherUI.updateDynamicColors(isToday ? base.currentRealTemp : base.high);
        /* Esta chamada agora é a ÚNICA responsável por atualizar a borda no DOM e refletirá o dia selecionado perfeitamente! */
        WeatherUI.updateWidgetBorder(base.desc);
    },

    renderForecastList() {
        const { data, currentDayIndex } = WeatherStore.getState();
        const list = document.getElementById('forecast-list');
        list.innerHTML = '';

        data.forEach((day, index) => {
            const el = document.createElement('div');
            el.className = `day ${index === currentDayIndex ? 'active-day' : ''} spin-${day.borderType}`;
            el.tabIndex = 0; 

            el.innerHTML = `
                <div class="day-name">${day.name}</div>
                <img src="${day.icon}" alt="${day.desc}">
                <div class="temps"><span class="high">${day.high}°</span> <span class="low">${day.low}°</span></div>
            `;

            const action = () => {
                if (index !== currentDayIndex) {
                    if (navigator.vibrate) navigator.vibrate(40);
                    WeatherStore.update({ currentDayIndex: index });
                    this.updateRealTimeView();
                    this.animateChartTransition();
                    this.renderForecastList();
                }
            };

            el.onclick = action;
            el.onkeydown = (e) => { if (e.key === 'Enter') action(); };

            list.appendChild(el);
        });
    },

    animateChartTransition() {
        const { data, currentDayIndex, currentTab } = WeatherStore.getState();
        const container = document.getElementById('chart-container');
        container.style.opacity = 0;
        container.style.transform = 'translateX(-20px)';

        setTimeout(() => {
            const dayData = data[currentDayIndex];
            if (!dayData) return;

            let minTemp = Math.min(...dayData.temp) - 2;

            const chartData = {
                arr: dayData[currentTab],
                hours: dayData.hours,
                degArr: dayData.windDeg
            };

            container.innerHTML = WeatherUI.generateCharts(currentTab, chartData, minTemp);

            container.style.opacity = 1;
            container.style.transform = 'translateX(0)';
        }, 300);
    },

    updateClock() {
        const { cityTimezoneOffset } = WeatherStore.getState();
        const now = new Date();
        const utcTime = now.getTime() + (now.getTimezoneOffset() * 60000);
        const cityTime = new Date(utcTime + (1000 * cityTimezoneOffset));

        const timeStr = cityTime.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        document.getElementById('current-day-time').innerText = timeStr;
    },
};

document.addEventListener('DOMContentLoaded', () => {
    WeatherApp.init();
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then(() => console.log('SW registrado'))
      .catch(err => console.log('Erro SW:', err));
  });
}