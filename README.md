# 🔱 Rashi Planet Tracker

**A Vedic Astrology & Planetary Tracking Application**

Rashi Planet Tracker is a Python Flask-based Vedic astrology application designed to explore planetary positions, birth charts, current planetary transits, divisional charts, Vimshottari Dasha, Shadbala, Sade Sati, Dhaiya, and traditional astrological insights.

Built using **Python, Flask, and Swiss Ephemeris**, the application provides an interactive interface with Sun and Moon themes, North Indian-style birth charts, and a 2D Rashi constellation wheel.

---

## ✨ Key Features

### 🌍 1. Live Planetary Positions

- Track all nine Navagraha planets:
  - Sun (Surya)
  - Moon (Chandra)
  - Mars (Mangal)
  - Mercury (Budh)
  - Jupiter (Guru)
  - Venus (Shukra)
  - Saturn (Shani)
  - Rahu
  - Ketu
- Planetary Rashi placements.
- Exact planetary longitude and degrees.
- Retrograde and direct planetary status.
- Planetary Rashi residence tracking.
- Current planetary positions based on selected date and time.

### 🪔 2. Janma Kundli – Birth Chart

- Generate a birth chart using birth date, time, and location.
- North Indian-style Kundli presentation.
- Display planetary placements across twelve Rashis.
- Explore planetary positions and their respective houses.

### 🌙 3. Chandra Kundli – Moon Chart

- Generate a Moon-based birth chart.
- Explore planetary placements relative to the natal Moon.
- Understand planetary positions from the Chandra Lagna perspective.

### 🔭 4. Current Rashi Chart

- Calculate planetary positions for a selected date and time.
- Display the current planetary arrangement across twelve Rashis.
- Explore current planetary placements.
- Compare current planetary positions with the birth chart.

### 🔄 5. Birth Chart × Current Transits

- Compare natal planetary positions with current transits.
- Explore planetary movement relative to the birth chart.
- View planetary transit information.
- Track changes in planetary placements over time.
- Explore life and planetary insights.

### 🧭 6. Divisional Charts (Varga Charts)

The application includes five divisional charts:

| Chart | Name | Purpose |
|---|---|---|
| D7 | Saptamsha | Children and progeny |
| D9 | Navamsha | Marriage and Dharma |
| D10 | Dashamsha | Career and profession |
| D12 | Dwadashamsha | Parents and lineage |
| D60 | Shashtiamsha | Traditional fine-grained chart analysis |

### ⏳ 7. Advanced Vimshottari Dasha Timeline

Explore planetary periods through a hierarchical Dasha system.

- Mahadasha (MD).
- Antardasha (AD).
- Pratyantardasha (PD).
- Current Mahadasha information.
- Current Antardasha information.
- Current Pratyantardasha information.
- Remaining Dasha duration.
- Dasha progress information.
- Expandable nested period timelines.

**Dasha Calculation Summary:**

- 9 Mahadasha periods.
- 81 Antardasha periods.
- 729 Pratyantardasha periods.

### 💪 8. Six-Fold Planetary Strength – Shadbala

Explore the six traditional components of planetary strength:

| Component | Description |
|---|---|
| Sthana Bala | Positional Strength |
| Dig Bala | Directional Strength |
| Kala Bala | Temporal Strength |
| Cheshta Bala | Motional Strength |
| Naisargika Bala | Natural Strength |
| Drik Bala | Aspectual Strength |

Additional information:

- Planetary strength totals.
- Shadbala in Rupas.
- Minimum strength comparisons.
- Individual planetary strength details.
- Seven classical planets.

*Note: Some Shadbala components are estimated approximations and should not be treated as a fully verified specialist-grade calculation.*

### 🪐 9. Sade Sati & Dhaiya Tracker

Track Saturn's movement relative to the natal Moon sign.

**Sade Sati Phases:**
- Rising Phase.
- Peak Phase.
- Setting Phase.

**Dhaiya Tracker:**
- Fourth-house Saturn transit.
- Eighth-house Saturn transit.

Additional features:
- Historical Saturn transit information.
- Upcoming transit information.
- Saturn's position relative to the natal Moon.
- Lahiri sidereal calculations.

### ♈ 10. Interactive 2D Rashi Constellation Wheel

- Circular twelve-Rashi constellation wheel.
- Planetary positions displayed on the wheel.
- Interactive Rashi sections.
- Rashi-wise planetary information.
- Lightweight moving cosmic visual effects.
- Click the cosmic illustration to pause or resume animation.

### 🔮 11. Life Analysis & Planetary Insights

Explore traditional astrological interpretations in different life areas:

- Marriage Analysis.
- Children Analysis.
- Family Analysis.
- Career Analysis.
- Birth chart and transit-based insights.

### ☀️ 12. Sun & Moon Themes

The application includes two visual themes:

**Sun Theme**
- Warm and bright visual appearance.

**Moon Theme**
- Cool silver-blue visual appearance.
- Theme-aware cards and sections.
- Adapted chart and planetary information styling.

---

## ♉ Rashi Lords & Traditional Worship

| Rashi | Ruling Planet | Traditional Worship |
|---|---|---|
| Mesha (Aries) | Mars (Mangal) | Hanuman or Shiva – Tuesday |
| Vrishabha (Taurus) | Venus (Shukra) | Goddess Lakshmi – Friday |
| Mithuna (Gemini) | Mercury (Budh) | Ganesha or Vishnu – Wednesday |
| Karka (Cancer) | Moon (Chandra) | Lord Shiva – Monday |
| Simha (Leo) | Sun (Surya) | Surya or Shiva – Sunday |
| Kanya (Virgo) | Mercury (Budh) | Ganesha or Vishnu – Wednesday |
| Tula (Libra) | Venus (Shukra) | Goddess Lakshmi – Friday |
| Vrishchika (Scorpio) | Mars (Mangal) | Hanuman or Shiva – Tuesday |
| Dhanu (Sagittarius) | Jupiter (Guru) | Vishnu or Brihaspati – Thursday |
| Makara (Capricorn) | Saturn (Shani) | Shiva, Hanuman, or Shani Dev – Saturday |
| Kumbha (Aquarius) | Saturn (Shani) | Shiva, Bhairav, or Shani Dev – Saturday |
| Meena (Pisces) | Jupiter (Guru) | Vishnu or Brihaspati – Thursday |

*These are traditional associations and may vary across regional and religious traditions.*

---

## 📸 Application Screenshots

Add your application screenshots inside the `screenshots` folder.

```text
screenshots/
├── dashboard.png
├── planetary-snapshot.png
├── rashi-residence-tracker.png
├── janma-kundli.png
├── chandra-kundli.png
├── current-rashi-chart.png
├── rashi-wheel.png
├── vimshottari-dasha.png
├── shadbala.png
├── sade-sati.png
└── life-analysis.png
└── planetary-transits.png
```

### Dashboard

![Rashi Planet Tracker Dashboard](screenshots/dashboard.png)

### Planetary Snapshot

![Planetary Snapshot](screenshots/planetary-snapshot.png)

### Rashi Residence Tracker

![Rashi Residence](screenshots/rashi-residence-tracker.png)

### Janma Kundli – Birth Chart

![Janma Kundli](screenshots/janma-kundli.png)

### Chandra Kundli – Moon Chart

![Chandra Kundli](screenshots/chandra-kundli.png)

### Current Rashi Chart

![Current Rashi Chart](screenshots/current-rashi-chart.png)

### 2D Rashi Constellation Wheel

![Rashi Constellation Wheel](screenshots/rashi-wheel.png)

### Vimshottari Dasha

![Vimshottari Dasha Timeline](screenshots/vimshottari-dasha.png)

### Shadbala – Planetary Strength

![Shadbala](screenshots/shadbala.png)

### Sade Sati & Dhaiya Tracker

![Sade Sati and Dhaiya](screenshots/sade-sati.png)

### Life Analysis

![Life Analysis](screenshots/life-analysis.png)

### Planetary Transits History

![Planetary Transits](screenshots/planetary-transits.png)
---



## 🛠️ Technology Stack

| Technology | Usage |
|---|---|
| Python | Backend programming |
| Flask | Web application framework |
| Swiss Ephemeris | Astronomical planetary calculations |
| PySwissEph | Python bindings for Swiss Ephemeris |
| HTML5 | Application structure |
| CSS3 | Interface design and themes |
| JavaScript | Interactive functionality |

---

## 🪐 Astronomical Calculation Settings

The application uses the following calculation configuration:

| Setting | Configuration |
|---|---|
| Zodiac | Sidereal |
| Ayanamsa | Lahiri |
| House System | Whole Sign, where applicable |
| Rahu | Mean Rahu |
| Ketu | 180° opposite Rahu |
| Ephemeris | Swiss Ephemeris |

Planetary calculations depend on the availability of the required Swiss Ephemeris data files.

---

## 💻 Installation & Setup

### Requirements

- Windows / Linux / macOS.
- Python 3.10 or later recommended.
- Internet connection for initial dependency installation.
- Swiss Ephemeris data files.

### Step 1 – Clone the Repository

```bash
git clone https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
```

### Step 2 – Open the Project Directory

```bash
cd YOUR-REPOSITORY
```

### Step 3 – Create a Virtual Environment

```bash
python -m venv .venv
```

### Step 4 – Activate the Environment

**Windows:**

```powershell
.venv\Scripts\activate
```

**Linux / macOS:**

```bash
source .venv/bin/activate
```

### Step 5 – Install Dependencies

```bash
python -m pip install --upgrade pip
pip install -r requirements.txt
```

### Step 6 – Check Ephemeris Files

Make sure the required Swiss Ephemeris files are available in the project's `ephe` directory.

Example:

```text
ephe/
├── sepl_18.se1
└── semo_18.se1
```

Your project may require additional ephemeris files depending on the calculations and date range.

### Step 7 – Run the Application

If your Flask entry-point file is `app.py`:

```bash
python app.py
```

### Step 8 – Open the Application

Open Chrome and visit:

```text
http://127.0.0.1:5000/
```

---

## 📱 Local Network Access

The application can be accessed from an Android phone or another device connected to the same Wi-Fi network.

1. Run the Flask application on your computer.
2. Configure the Flask server to listen on `0.0.0.0` if necessary.
3. Find your computer's local IP address:

```powershell
ipconfig
```

4. Open Chrome on your phone.
5. Enter the computer's local IP address with port `5000`.

Example:

```text
http://192.168.1.100:5000/
```

The computer must remain switched on and the Flask application must remain running.

This provides local network access and does not require paid cloud hosting.

---

## 🚀 Future Development

Planned possibilities:

- Android application (APK).
- Offline Android planetary calculations.
- Daily Horoscope for all twelve Rashis.
- Additional divisional charts.
- More detailed planetary transit analysis.
- Improved astrological reports.
- Additional interactive visualizations.

---

## ⚠️ Disclaimer

Rashi Planet Tracker is intended for personal astrology research, exploration, and informational purposes.

Astrological interpretations and predictions are based on traditional Vedic astrology concepts. They are not scientifically established facts and should not replace professional advice.

Shadbala and other calculated indicators may use approximations. Verify important calculations independently if specialist-level precision is required.

---

## 🤝 Contributions

Suggestions, bug reports, and improvements are welcome.

When reporting an issue, please include:

- Operating system.
- Python version.
- Error message from the terminal.
- Browser console error, if applicable.
- Steps to reproduce the issue.

---

## 📄 License

No license has been specified yet.

Add a `LICENSE` file to the repository if you intend to define permissions for using, modifying, and distributing this project.

---

**Made with Python, Flask & Swiss Ephemeris.** 🔱
