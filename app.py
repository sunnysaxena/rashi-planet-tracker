from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from flask import Flask, jsonify, render_template, request
import swisseph as swe
from pathlib import Path

EPHE_DIR = Path(__file__).resolve().parent / "ephe"
swe.set_ephe_path(str(EPHE_DIR))

app = Flask(__name__)

# Vedic sidereal calculations using Lahiri / Chitrapaksha ayanamsa.
swe.set_sid_mode(swe.SIDM_LAHIRI)

SIGNS = [
    "Aries (Mesha)", "Taurus (Vrishabha)", "Gemini (Mithuna)",
    "Cancer (Karka)", "Leo (Simha)", "Virgo (Kanya)",
    "Libra (Tula)", "Scorpio (Vrishchika)", "Sagittarius (Dhanu)",
    "Capricorn (Makara)", "Aquarius (Kumbha)", "Pisces (Meena)"
]
PLANETS = [
    ("Sun", swe.SUN, "Surya"),
    ("Moon", swe.MOON, "Chandra"),
    ("Mars", swe.MARS, "Mangal"),
    ("Mercury", swe.MERCURY, "Budh"),
    ("Jupiter", swe.JUPITER, "Guru"),
    ("Venus", swe.VENUS, "Shukra"),
    ("Saturn", swe.SATURN, "Shani"),
    ("Rahu (Mean)", swe.MEAN_NODE, "Rahu"),
]


def parse_local_datetime(value, tz_name):
    try:
        tz = ZoneInfo(tz_name)
    except ZoneInfoNotFoundError:
        raise ValueError(f"Unknown time zone: {tz_name}")
    try:
        local_dt = datetime.fromisoformat(value)
    except (TypeError, ValueError):
        raise ValueError("Enter a valid date and time.")
    if local_dt.tzinfo is None:
        local_dt = local_dt.replace(tzinfo=tz)
    else:
        local_dt = local_dt.astimezone(tz)
    return local_dt, local_dt.astimezone(timezone.utc)


def julian_day(dt_utc):
    hour = dt_utc.hour + dt_utc.minute / 60 + dt_utc.second / 3600 + dt_utc.microsecond / 3_600_000_000
    return swe.julday(dt_utc.year, dt_utc.month, dt_utc.day, hour, swe.GREG_CAL)


def norm360(value):
    return value % 360.0


def sign_info(longitude):
    longitude = norm360(longitude)
    sign_index = int(longitude // 30)
    within = longitude - sign_index * 30
    degree = int(within)
    minute_float = (within - degree) * 60
    minute = int(minute_float)
    second = (minute_float - minute) * 60
    return {
        "sign_index": sign_index,
        "rashi": SIGNS[sign_index],
        "degree": degree,
        "minute": minute,
        "second": round(second, 1),
        "formatted": f'{degree:02d}° {minute:02d}\' {second:04.1f}"'
    }


def calculate_positions(dt_utc):
    jd = julian_day(dt_utc)
    flags = swe.FLG_SWIEPH | swe.FLG_SIDEREAL | swe.FLG_SPEED
    results = []
    longitudes = {}
    for name, body, sanskrit in PLANETS:
        calculation = swe.calc_ut(jd, body, flags)
        values = calculation[0]
        longitude = norm360(values[0])
        speed = values[3]
        longitudes[name] = longitude
        item = {
            "planet": name,
            "sanskrit": sanskrit,
            "longitude": round(longitude, 6),
            "speed_deg_day": round(speed, 6),
            "motion": "Retrograde" if speed < 0 else "Direct",
            **sign_info(longitude)
        }
        results.append(item)

    # Ketu is exactly opposite the selected Rahu node.
    ketu_longitude = norm360(longitudes["Rahu (Mean)"] + 180.0)
    rahu_item = next(x for x in results if x["planet"] == "Rahu (Mean)")
    results.append({
        "planet": "Ketu (Mean)",
        "sanskrit": "Ketu",
        "longitude": round(ketu_longitude, 6),
        "speed_deg_day": rahu_item["speed_deg_day"],
        "motion": rahu_item["motion"],
        **sign_info(ketu_longitude)
    })
    return results




def longitude_at(dt, body, offset=0.0):
    jd = julian_day(dt)

    calculation = swe.calc_ut(
        jd,
        body,
        swe.FLG_SWIEPH | swe.FLG_SIDEREAL | swe.FLG_SPEED
    )
    # pysweph builds may return (values, flags, message), while other
    # compatible builds return (values, flags). The first item is values.
    result = calculation[0]
    return norm360(result[0] + offset)



def refine_ingress(left, right, body, old_sign, offset=0.0):
    # Bisection to locate a sign boundary to roughly one second.
    for _ in range(30):
        middle = left + (right - left) / 2
        if int(longitude_at(middle, body, offset) // 30) == old_sign:
            left = middle
        else:
            right = middle
    return right


def find_nearest_rashi_boundary(dt_utc, body, offset, direction, max_days):
    """Find the nearest previous or next sidereal 30-degree sign boundary."""
    current_sign = int(longitude_at(dt_utc, body, offset) // 30)
    step = timedelta(days=1)
    newer_or_older = dt_utc

    for _ in range(max_days):
        sample = newer_or_older + (step if direction == "next" else -step)
        sample_sign = int(longitude_at(sample, body, offset) // 30)
        if sample_sign != current_sign:
            if direction == "next":
                return refine_ingress(newer_or_older, sample, body, current_sign, offset)
            return refine_ingress(sample, newer_or_older, body, sample_sign, offset)
        newer_or_older = sample
    return None


def format_duration(seconds):
    seconds = max(0, int(seconds))
    days, remainder = divmod(seconds, 86400)
    hours, remainder = divmod(remainder, 3600)
    minutes = remainder // 60
    parts = []
    if days:
        parts.append(f"{days}d")
    if hours or days:
        parts.append(f"{hours}h")
    parts.append(f"{minutes}m")
    return " ".join(parts)


def calculate_rashi_durations(dt_utc, tz):
    """Calculate current sign entry/exit boundaries using Swiss Ephemeris."""
    now = dt_utc
    entries = []
    search_limits = {
        "Sun": 45, "Moon": 4, "Mars": 260, "Mercury": 120,
        "Jupiter": 650, "Venus": 120, "Saturn": 1700,
        "Rahu (Mean)": 1100
    }
    bodies = [(name, body, sanskrit, 0.0) for name, body, sanskrit in PLANETS]
    rahu = next(item for item in PLANETS if item[0] == "Rahu (Mean)")
    bodies.append(("Ketu (Mean)", rahu[1], "Ketu", 180.0))

    for name, body, sanskrit, offset in bodies:
        longitude = longitude_at(now, body, offset)
        sign_index = int(longitude // 30)
        limit = search_limits.get(name, 1100)
        entry = find_nearest_rashi_boundary(now, body, offset, "previous", limit)
        exit_time = find_nearest_rashi_boundary(now, body, offset, "next", limit)
        entry_local = entry.astimezone(tz) if entry else None
        exit_local = exit_time.astimezone(tz) if exit_time else None
        elapsed = (now - entry).total_seconds() if entry else None
        remaining = (exit_time - now).total_seconds() if exit_time else None
        total = (exit_time - entry).total_seconds() if entry and exit_time else None
        entries.append({
            "planet": name,
            "sanskrit": sanskrit,
            "rashi": SIGNS[sign_index],
            "sign_index": sign_index,
            "longitude": round(longitude, 6),
            "entered_at": entry_local.isoformat(timespec="seconds") if entry_local else None,
            "exits_at": exit_local.isoformat(timespec="seconds") if exit_local else None,
            "time_in_rashi_seconds": round(elapsed) if elapsed is not None else None,
            "time_remaining_seconds": round(remaining) if remaining is not None else None,
            "total_stay_seconds": round(total) if total is not None else None,
            "time_in_rashi": format_duration(elapsed) if elapsed is not None else "Not available",
            "time_remaining": format_duration(remaining) if remaining is not None else "Not available"
        })
    return entries


def nakshatra_info(longitude):
    names = [
        "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra",
        "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni",
        "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha",
        "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha",
        "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada",
        "Uttara Bhadrapada", "Revati"
    ]
    span = 360.0 / 27.0
    index = min(26, int(norm360(longitude) / span))
    within = norm360(longitude) - index * span
    pada = min(4, int(within / (span / 4)) + 1)
    return {"name": names[index], "pada": pada}


VIMSHOTTARI_ORDER = [
    ("Ketu", 7), ("Venus", 20), ("Sun", 6), ("Moon", 10),
    ("Mars", 7), ("Rahu", 18), ("Jupiter", 16),
    ("Saturn", 19), ("Mercury", 17)
]
VIMSHOTTARI_YEARS = 120.0
DASHA_YEAR_DAYS = 365.2425

DASHA_THEMES = {
    "Ketu": "Simplification, detachment, research, spiritual reflection and letting go.",
    "Venus": "Relationships, comforts, creativity, agreements, learning and material values.",
    "Sun": "Identity, confidence, leadership, visibility, authority and responsibility.",
    "Moon": "Home, family, emotional patterns, care, public connection and adaptability.",
    "Mars": "Initiative, courage, competition, property, action and managing impatience.",
    "Rahu": "Ambition, unfamiliar opportunities, technology, networks and strong desires.",
    "Jupiter": "Learning, guidance, growth, ethics, children, mentors and broader perspective.",
    "Saturn": "Discipline, duty, patience, long-term work, boundaries and gradual results.",
    "Mercury": "Communication, trade, analysis, study, writing, negotiation and skills."
}

def calculate_vimshottari_dasha(moon_longitude, birth_utc, tz, positions):
    """Build birth-based Vimshottari Mahadasha/Antardasha periods.

    Period lengths follow the traditional 120-year Vimshottari cycle. Calendar
    conversion uses 365.2425 days per dasha year; interpretations remain
    contextual rather than assigning a universal good/bad label to a planet.
    """
    nak_span = 360.0 / 27.0
    nak_index = min(26, int(norm360(moon_longitude) / nak_span))
    nak_fraction = (norm360(moon_longitude) - nak_index * nak_span) / nak_span
    first_index = nak_index % 9
    first_lord, first_years = VIMSHOTTARI_ORDER[first_index]
    elapsed_first_days = first_years * nak_fraction * DASHA_YEAR_DAYS
    cursor = birth_utc - timedelta(days=elapsed_first_days)
    natal_by_name = {p["planet"].replace(" (Mean)", ""): p for p in positions}
    periods = []

    for offset in range(9):
        lord, years = VIMSHOTTARI_ORDER[(first_index + offset) % 9]
        start = cursor
        end = start + timedelta(days=years * DASHA_YEAR_DAYS)
        antars = []
        antar_cursor = start
        lord_index = next(i for i, item in enumerate(VIMSHOTTARI_ORDER) if item[0] == lord)
        for sub_offset in range(9):
            sub_lord, sub_years = VIMSHOTTARI_ORDER[(lord_index + sub_offset) % 9]
            sub_end = antar_cursor + timedelta(days=years * sub_years / VIMSHOTTARI_YEARS * DASHA_YEAR_DAYS)
            natal = natal_by_name.get(lord)
            pratyantars = []
            praty_cursor = antar_cursor
            sub_lord_index = next(i for i, item in enumerate(VIMSHOTTARI_ORDER) if item[0] == sub_lord)
            for praty_offset in range(9):
                praty_lord, praty_years = VIMSHOTTARI_ORDER[(sub_lord_index + praty_offset) % 9]
                praty_end = praty_cursor + timedelta(
                    days=years * sub_years * praty_years / (VIMSHOTTARI_YEARS ** 2) * DASHA_YEAR_DAYS
                )
                pratyantars.append({
                    "lord": praty_lord,
                    "start": praty_cursor.astimezone(tz).isoformat(timespec="seconds"),
                    "end": praty_end.astimezone(tz).isoformat(timespec="seconds"),
                    "years": round((praty_end - praty_cursor).total_seconds() / (DASHA_YEAR_DAYS * 86400), 5)
                })
                praty_cursor = praty_end
            # Anchor the last boundary to the Antardasha end to avoid accumulated
            # floating-point date drift in nested periods.
            pratyantars[-1]["end"] = sub_end.astimezone(tz).isoformat(timespec="seconds")
            antars.append({
                "lord": sub_lord,
                "start": antar_cursor.astimezone(tz).isoformat(timespec="seconds"),
                "end": sub_end.astimezone(tz).isoformat(timespec="seconds"),
                "years": round((sub_end - antar_cursor).total_seconds() / (DASHA_YEAR_DAYS * 86400), 3),
                "pratyantardashas": pratyantars
            })
            antar_cursor = sub_end
        natal = natal_by_name.get(lord)
        periods.append({
            "lord": lord, "years": years,
            "start": start.astimezone(tz).isoformat(timespec="seconds"),
            "end": end.astimezone(tz).isoformat(timespec="seconds"),
            "theme": DASHA_THEMES[lord],
            "natal_rashi": natal.get("rashi") if natal else None,
            "natal_house": natal.get("house") if natal else None,
            "antardashas": antars
        })
        cursor = end

    return {
        "system": "Vimshottari Dasha",
        "birth_nakshatra": nakshatra_info(moon_longitude),
        "starting_mahadasha": first_lord,
        "balance_at_birth_years": round(first_years * (1 - nak_fraction), 3),
        "periods": periods,
        "calculation_note": "Traditional 120-year Vimshottari sequence with Mahadasha, Antardasha and Pratyantardasha; date boundaries use a 365.2425-day dasha year."
    }


DIVISIONAL_CHARTS = {
    "D7": (7, "Saptamsa", "Children, creativity and continuity"),
    "D9": (9, "Navamsa", "Marriage, relationships and dharma"),
    "D10": (10, "Dashamsa", "Career and profession"),
    "D12": (12, "Dwadashamsa", "Parents and ancestral themes"),
    "D60": (60, "Shashtiamsa", "Traditional deeper chart analysis"),
}

def divisional_sign(longitude, division):
    """Return the Parashari divisional sign and within-sign degree.

    Sign indexing is Aries=0. Segment allocation follows the traditional
    odd/even and movable/fixed/dual sign rules for D7, D9, D10, D12 and D60.
    """
    lon = norm360(longitude)
    natal_sign = int(lon // 30)
    within = lon - natal_sign * 30
    segment_size = 30.0 / division
    segment = min(division - 1, int(within / segment_size))

    if division == 7:
        start = natal_sign if natal_sign % 2 == 0 else (natal_sign + 6) % 12
    elif division == 9:
        modality = natal_sign % 3  # movable, fixed, dual
        start = (natal_sign + (0 if modality == 0 else 8 if modality == 1 else 4)) % 12
    elif division == 10:
        start = natal_sign if natal_sign % 2 == 0 else (natal_sign + 8) % 12
    elif division == 12:
        start = natal_sign
    elif division == 60:
        start = 0 if natal_sign % 2 == 0 else 6
    else:
        raise ValueError(f"Unsupported divisional chart D{division}.")

    varga_sign = (start + segment) % 12
    degree_in_segment = within - segment * segment_size
    mapped_degree = degree_in_segment / segment_size * 30.0
    return varga_sign, mapped_degree


def calculate_divisional_chart(base_chart, division, code, title, purpose):
    """Build a whole-sign North Indian divisional chart from natal longitudes."""
    asc_sign, asc_degree = divisional_sign(base_chart["lagna"]["longitude"], division)
    positions = []
    for source in base_chart["positions"]:
        sign_index, mapped_degree = divisional_sign(source["longitude"], division)
        item = dict(source)
        item.update({
            "sign_index": sign_index,
            "rashi": SIGNS[sign_index],
            "house": ((sign_index - asc_sign) % 12) + 1,
            "varga_degree": round(mapped_degree, 4),
        })
        positions.append(item)
    return {
        "chart_type": f"{code} {title}",
        "code": code,
        "title": title,
        "purpose": purpose,
        "division": division,
        "lagna": {"sign_index": asc_sign, "rashi": SIGNS[asc_sign], "longitude": round(asc_degree, 4)},
        "positions": positions,
        "method": "Parashari sign-allocation rules; whole-sign houses",
    }


# Shadbala implementation: seven classical grahas only (BPHS-style conventions).
SHADBALA_PLANETS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]
EXALTATION = {"Sun":10.0,"Moon":33.0,"Mars":298.0,"Mercury":165.0,"Jupiter":95.0,"Venus":357.0,"Saturn":200.0}
OWN_SIGNS = {"Sun":{4},"Moon":{3},"Mars":{0,7},"Mercury":{2,5},"Jupiter":{8,11},"Venus":{1,6},"Saturn":{9,10}}
NATURAL = {"Sun":60.0,"Moon":51.43,"Venus":42.86,"Jupiter":34.29,"Mercury":25.71,"Mars":17.14,"Saturn":8.57}
MINIMUM_RUPAS = {"Sun":5.0,"Moon":6.0,"Mars":5.0,"Mercury":7.0,"Jupiter":6.5,"Venus":5.5,"Saturn":5.0}
# Natural friendship matrix; neutral is omitted and inferred where neither side is friend/enemy.
FRIENDS = {
 "Sun":{"Moon","Mars","Jupiter"}, "Moon":{"Sun","Mercury"},
 "Mars":{"Sun","Moon","Jupiter"}, "Mercury":{"Sun","Venus"},
 "Jupiter":{"Sun","Moon","Mars"}, "Venus":{"Mercury","Saturn"},
 "Saturn":{"Mercury","Venus"}}
ENEMIES = {
 "Sun":{"Venus","Saturn"}, "Moon":set(), "Mars":{"Mercury"},
 "Mercury":{"Moon"}, "Jupiter":{"Mercury","Venus"},
 "Venus":{"Sun","Moon"}, "Saturn":{"Sun","Moon","Mars"}}

def _arc(a,b):
    d=abs((a-b)%360.0)
    return min(d,360.0-d)

def _varga_sign(longitude, division):
    sign=int(norm360(longitude)//30); within=norm360(longitude)%30
    seg=min(division-1,int(within/(30.0/division)))
    if division==2:
        return (4 if sign%2==0 else 3) if seg==0 else (3 if sign%2==0 else 4)
    elif division==3:
        return (sign + [0,4,8][seg]) % 12
    elif division==30:
        # Parashara's unequal D30 allocation, converted to sign steps.
        odd=sign%2==0
        limits=[(0,5,0),(5,10,10),(10,18,8),(18,25,2),(25,30,6)] if odd else [(0,5,1),(5,12,5),(12,20,11),(20,25,9),(25,30,7)]
        return next(target for lo,hi,target in limits if lo<=within<hi)
    else:
        return divisional_sign(longitude,division)[0]
    return (start+seg)%12

def _dignity_points(planet, sign, positions):
    # Panchadha maitri combines natural friendship with temporary sign friendship.
    lord=next((pl for pl, signs in OWN_SIGNS.items() if sign in signs),None)
    if lord is None: return 10.0
    if lord==planet: return 30.0
    natural_friend=lord in FRIENDS.get(planet,set())
    natural_enemy=lord in ENEMIES.get(planet,set())
    neutral=not natural_friend and not natural_enemy
    source_sign=next(p["sign_index"] for p in positions if p["planet"]==planet)
    lord_sign=next(p["sign_index"] for p in positions if p["planet"]==lord)
    relative=(lord_sign-source_sign)%12
    temporary_friend=relative in (1,2,3,9,10,11)  # 2nd, 3rd, 4th, 10th, 11th, 12th
    if natural_friend and temporary_friend: return 45.0
    if natural_friend and not temporary_friend: return 10.0
    if natural_enemy and temporary_friend: return 10.0
    if natural_enemy and not temporary_friend: return 2.0
    return 15.0 if temporary_friend else 4.0

def calculate_shadbala(local_dt, utc_dt, lat, lon, positions, asc_longitude, houses):
    """Return component scores in virupas and totals in rupas. Nodes are excluded by BPHS."""
    by={p["planet"]:p for p in positions}
    jd=julian_day(utc_dt)
    sun=by["Sun"]["longitude"]; moon=by["Moon"]["longitude"]
    elong=_arc(sun,moon)
    paksha_pool=elong/3.0
    # Four angular bhava midpoints from Swiss Ephemeris (sidereal).
    cusps=[norm360(houses[0][i]) for i in (0,3,6,9)]
    # sunrise/sunset for local civil date; used for day/night and tribhaga.
    flags=swe.FLG_SWIEPH
    local_midnight=local_dt.replace(hour=0,minute=0,second=0,microsecond=0).astimezone(timezone.utc)
    jd0=julian_day(local_midnight)
    geopos=(float(lon),float(lat),0.0)
    birth_jd=jd
    try:
        rise_result=swe.rise_trans(jd0,swe.SUN,swe.CALC_RISE,geopos,0.0,0.0,flags)
        set_result=swe.rise_trans(jd0,swe.SUN,swe.CALC_SET,geopos,0.0,0.0,flags)
        if rise_result[0] < 0 or set_result[0] < 0:
            raise ValueError("Sunrise/sunset is unavailable for this location and date.")
        rise=rise_result[1][0]
        setting=set_result[1][0]
        if setting<=rise: setting+=1.0
        birth_jd=jd
        is_day=rise<=birth_jd<setting
        if birth_jd<rise: day_start=rise-1.0; day_end=rise
        elif birth_jd>=setting: day_start=setting; day_end=rise+1.0
        else: day_start=rise; day_end=setting
        fraction=(birth_jd-day_start)/(day_end-day_start)
        third=min(2,int(max(0,fraction)*3))
    except Exception:
        # Fallback: apparent local clock time; clearly reported in metadata.
        is_day=6<=local_dt.hour<18
        fraction=(local_dt.hour%12)/12.0
        third=min(2,int(fraction*3))
        rise=setting=None
    weekday=(local_dt.date() if (rise is None or birth_jd>=rise) else (local_dt.date()-timedelta(days=1))).weekday() # Hindu weekday begins at sunrise
    weekday_lord={0:"Moon",1:"Mars",2:"Mercury",3:"Jupiter",4:"Venus",5:"Saturn",6:"Sun"}[weekday]
    # Hora lord: Chaldean order, first hora ruled by weekday lord.
    chaldean=["Saturn","Jupiter","Mars","Sun","Venus","Mercury","Moon"]
    start_index=chaldean.index(weekday_lord)
    if rise is not None and setting is not None:
        if birth_jd < rise:
            previous_rise=rise-1.0
            next_rise=rise
            elapsed=birth_jd-previous_rise
            hora_fraction=elapsed/(next_rise-previous_rise)
        elif birth_jd >= setting:
            next_rise=rise+1.0
            elapsed=birth_jd-setting
            hora_fraction=12.0 + 12.0*elapsed/(next_rise-setting)
        else:
            hora_fraction=12.0*(birth_jd-rise)/(setting-rise)
        hora_index=int(max(0,min(23.999,hora_fraction)))
    else:
        hora_index=int(local_hour if 'local_hour' in locals() else local_dt.hour)%24
    hora_lord=chaldean[(start_index+hora_index)%7]
    tribhaga_lord=((["Mercury","Sun","Saturn"] if is_day else ["Moon","Venus","Mars"])[third])
    # Declination and tropical longitude for Ayana Bala.
    declinations={}
    tropical={}
    for name in SHADBALA_PLANETS:
        body=next(body for pname,body,_ in PLANETS if pname==name)
        vals=swe.calc_ut(jd,body,swe.FLG_SWIEPH|swe.FLG_EQUATORIAL)[0]
        declinations[name]=float(vals[1])
        tropical[name]=float(swe.calc_ut(jd,body,swe.FLG_SWIEPH)[0][0])
    result=[]
    for name in SHADBALA_PLANETS:
        item=by[name]; L=item["longitude"]; sign=item["sign_index"]
        # Uchcha Bala.
        uccha=max(0.0,(180.0-_arc(L,EXALTATION[name]))/3.0)
        # Saptavargaja: seven vargas D1,D2,D3,D7,D9,D12,D30.
        sapt=0.0; varga_detail=[]
        for div in (1,2,3,7,9,12,30):
            vs=sign if div==1 else _varga_sign(L,div)
            pts=_dignity_points(name,vs,positions)
            # Moolatrikona bonus replaces ordinary own-sign grade in its classical arc.
            if div==1:
                mt_arcs={"Sun":(4,0,20),"Moon":(1,4,30),"Mars":(0,0,12),"Mercury":(5,15,20),"Jupiter":(8,0,10),"Venus":(6,0,15),"Saturn":(10,0,20)}
                ms,lo,hi=mt_arcs[name]
                deg=L%30
                if sign==ms and lo<=deg<hi: pts=45.0
            sapt+=pts; varga_detail.append({"division":f"D{div}","points":round(pts,2)})
        # Ojhayugma: 15 each for suitable odd/even rasi and navamsa.
        suitable_even=name in ("Moon","Venus")
        rasi_match=(sign%2==1) if suitable_even else (sign%2==0)
        nav_sign=_varga_sign(L,9)
        nav_match=(nav_sign%2==1) if suitable_even else (nav_sign%2==0)
        ojha=(15.0 if rasi_match else 0.0)+(15.0 if nav_match else 0.0)
        # Whole-sign kendra classification from Lagna.
        house=((sign-int(asc_longitude//30))%12)+1
        kend=60.0 if house in (1,4,7,10) else 30.0 if house in (2,5,8,11) else 15.0
        # Drekkana sex-class convention: male Sun/Mars/Jupiter, neuter Mercury/Saturn, female Moon/Venus.
        dec=int((L%30)//10)
        class_for={"Sun":0,"Mars":0,"Jupiter":0,"Mercury":1,"Saturn":1,"Moon":2,"Venus":2}[name]
        drek=15.0 if dec==class_for else 0.0
        sthana=uccha+sapt+ojha+kend+drek
        # Dig Bala from angular cusps; weak cusps are 4th, 10th, 1st, 7th respectively.
        weak_cusp={"Sun":cusps[1],"Mars":cusps[1],"Jupiter":cusps[2],"Mercury":cusps[2],"Saturn":cusps[0],"Moon":cusps[3],"Venus":cusps[3]}[name]
        dig=_arc(L,weak_cusp)/3.0
        # Kala: nathonnata, paksha, tribhaga, weekday, hora, ayana.
        # Nathonnata is continuously scaled around local solar day/night; simplified half-cycle.
        local_hour=local_dt.hour+local_dt.minute/60+local_dt.second/3600
        hour_angle=abs(local_hour-12.0)
        night_pref=name in ("Moon","Mars","Saturn")
        nat= max(0.0,min(60.0,(hour_angle/12.0 if night_pref else 1.0-hour_angle/12.0)*60.0))
        paksha=paksha_pool if name in ("Moon","Mercury","Venus","Jupiter") else 60.0-paksha_pool
        tribhaga=60.0 if name=="Jupiter" or name==tribhaga_lord else 0.0
        vara=45.0 if name==weekday_lord else 0.0
        hora=60.0 if name==hora_lord else 0.0
        dec=declinations[name]
        # Ayana from measured declination, north-favoured for Sun/Mars/Jupiter/Venus, south for Moon/Saturn, absolute for Mercury.
        if name=="Mercury": ayana=(24.0+abs(dec))/48.0*60.0
        else:
            fav=(dec>=0) if name in ("Sun","Mars","Jupiter","Venus") else (dec<0)
            ayana=(24.0+abs(dec) if fav else 24.0-abs(dec))/48.0*60.0
            ayana=max(0.0,min(60.0,ayana))
        kala=nat+paksha+tribhaga+vara+hora+ayana
        # Cheshta: BPHS pairs Sun with Ayana and Moon with Paksha; other planets use speed-based motion proxy.
        if name=="Sun": cheshta=ayana
        elif name=="Moon": cheshta=paksha
        else:
            speed=abs(float(item.get("speed_deg_day",0)))
            mean_speed={"Mars":0.524,"Mercury":1.383,"Jupiter":0.083,"Venus":1.2,"Saturn":0.034}[name]
            ratio=min(1.5,speed/max(mean_speed,0.0001))
            if item.get("motion")=="Retrograde":
                cheshta=60.0*(0.80+0.20*min(1.0,ratio/1.5))
            else:
                cheshta=30.0*min(1.0,ratio)
        # Drik Bala: approximate degree-weighted Parashari aspects; nodes do not cast in this BPHS convention.
        drik=0.0; aspect_rows=[]
        for other in SHADBALA_PLANETS:
            if other==name: continue
            sep=_arc(L,by[other]["longitude"])
            aspect=0.0
            # 7th aspect full; special aspects: Mars 4/8, Jupiter 5/9, Saturn 3/10.
            targets={"Mars":[90,150],"Jupiter":[120],"Saturn":[60,90]}.get(other,[])
            if abs(sep-180)<=15: aspect=max(aspect,60.0*(1-abs(sep-180)/15))
            for target in targets:
                if abs(sep-target)<=15: aspect=max(aspect,45.0*(1-abs(sep-target)/15))
            if aspect:
                benefic=other in ("Jupiter","Venus") or (other=="Mercury")
                # Mercury/Jupiter whole-aspect clause is represented by full contribution.
                contribution=aspect if other in ("Mercury","Jupiter") else (aspect/4.0)*(1 if benefic else -1)
                drik+=contribution; aspect_rows.append({"from":other,"virupas":round(contribution,2)})
        total=sthana+dig+kala+cheshta+NATURAL[name]+drik
        rupas=total/60.0; required=MINIMUM_RUPAS[name]
        result.append({"planet":name,"sanskrit":item["sanskrit"],"components":{
            "sthana":round(sthana,2),"dig":round(dig,2),"kala":round(kala,2),"cheshta":round(cheshta,2),"naisargika":round(NATURAL[name],2),"drik":round(drik,2)},
            "subcomponents":{"uchcha":round(uccha,2),"saptavargaja":round(sapt,2),"ojhayugma":round(ojha,2),"kendradi":round(kend,2),"drekkana":round(drek,2),"nathonnata":round(nat,2),"paksha":round(paksha,2),"tribhaga":round(tribhaga,2),"vara":round(vara,2),"hora":round(hora,2),"ayana":round(ayana,2)},
            "varga_detail":varga_detail,"aspect_detail":aspect_rows,"total_virupas":round(total,2),"total_rupas":round(rupas,2),"required_rupas":required,"ratio_percent":round(rupas/required*100,1),"status":"Meets traditional minimum" if rupas>=required else "Below traditional minimum"})
    return {"system":"BPHS-based Shadbala · Lahiri sidereal · whole-sign Kendradi convention","unit":"Virupas; 60 Virupas = 1 Rupa","planets":result,"note":"Seven classical planets only; Rahu and Ketu are excluded. This is a practical BPHS-based estimate, not a strict canonical implementation: Cheshta uses a speed proxy, Nathonnata uses local clock time, year/month lord and Yuddha adjustments are omitted, and Drik uses degree-window aspect approximations. Compare as an in-app guide rather than expecting exact agreement with specialist Jyotish software.","sunrise_sunset_available":bool(rise and setting)}



def sade_sati_dhaiya_periods(moon_longitude, observation_utc, tz):
    """Calculate Saturn sign intervals around the observation date against natal Moon."""
    moon_sign = int(norm360(float(moon_longitude)) // 30)
    start = observation_utc - timedelta(days=round(15 * 365.2425))
    end = observation_utc + timedelta(days=round(15 * 365.2425))
    saturn_body = swe.SATURN
    boundaries = [(start, int(longitude_at(start, saturn_body) // 30))]
    cursor = start
    old_sign = boundaries[0][1]
    # A one-day scan catches normal and retrograde Saturn sign re-entries.
    while cursor < end:
        sample = min(cursor + timedelta(days=1), end)
        new_sign = int(longitude_at(sample, saturn_body) // 30)
        if new_sign != old_sign:
            ingress = refine_ingress(cursor, sample, saturn_body, old_sign)
            boundaries.append((ingress, new_sign))
            old_sign = new_sign
        cursor = sample
    boundaries.append((end, int(longitude_at(end, saturn_body) // 30)))

    def classify(saturn_sign):
        distance = (saturn_sign - moon_sign) % 12
        if distance == 11:
            return ("Sade Sati", "Rising phase", "Saturn transits the 12th sign from natal Moon")
        if distance == 0:
            return ("Sade Sati", "Peak phase", "Saturn transits the natal Moon sign")
        if distance == 1:
            return ("Sade Sati", "Setting phase", "Saturn transits the 2nd sign from natal Moon")
        if distance == 3:
            return ("Dhaiya", "Kantaka Shani · 4th", "Saturn transits the 4th sign from natal Moon")
        if distance == 7:
            return ("Dhaiya", "Ashtama Shani · 8th", "Saturn transits the 8th sign from natal Moon")
        return None

    periods = []
    for i in range(len(boundaries) - 1):
        period_start, saturn_sign = boundaries[i]
        period_end, _ = boundaries[i + 1]
        details = classify(saturn_sign)
        if not details:
            continue
        kind, phase, explanation = details
        start_local = period_start.astimezone(tz)
        end_local = period_end.astimezone(tz)
        periods.append({
            "kind": kind, "phase": phase, "explanation": explanation,
            "saturn_sign": SIGNS[saturn_sign], "saturn_sign_index": saturn_sign,
            "start": start_local.isoformat(timespec="minutes"),
            "end": end_local.isoformat(timespec="minutes"),
            "active": period_start <= observation_utc < period_end
        })
    active = next((x for x in periods if x["active"]), None)
    next_period = next((x for x in periods if period_start_after(x, observation_utc)), None)
    saturn_now = int(longitude_at(observation_utc, saturn_body) // 30)
    return {
        "moon_rashi": SIGNS[moon_sign], "saturn_rashi": SIGNS[saturn_now],
        "active": active, "next": next_period, "periods": periods,
        "observation": observation_utc.astimezone(tz).isoformat(timespec="minutes"),
        "method": "Lahiri sidereal Saturn sign transits relative to natal Moon; retrograde re-entries are shown as separate intervals."
    }


def period_start_after(period, observation_utc):
    # Period timestamps carry the requested local timezone offset.
    return datetime.fromisoformat(period["start"]).astimezone(timezone.utc) > observation_utc

def calculate_birth_chart(local_value, tz_name, latitude, longitude):
    tz = ZoneInfo(tz_name)
    local_dt, utc_dt = parse_local_datetime(local_value, tz_name)
    lat, lon = float(latitude), float(longitude)
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError("Latitude must be -90 to 90 and longitude -180 to 180.")
    jd = julian_day(utc_dt)
    houses = swe.houses_ex(jd, lat, lon, b'P', swe.FLG_SIDEREAL)
    asc_longitude = norm360(houses[1][0])
    asc = sign_info(asc_longitude)
    asc_sign = asc["sign_index"]
    positions = calculate_positions(utc_dt)
    shadbala = calculate_shadbala(local_dt, utc_dt, lat, lon, positions, asc_longitude, houses)
    for item in positions:
        item["house"] = ((item["sign_index"] - asc_sign) % 12) + 1
        item["nakshatra"] = nakshatra_info(item["longitude"])
    asc.update({"longitude": round(asc_longitude, 6), "nakshatra": nakshatra_info(asc_longitude)})
    moon_position = next(x for x in positions if x["planet"] == "Moon")
    dasha = calculate_vimshottari_dasha(moon_position["longitude"], utc_dt, tz, positions)
    chart = {
        "birth_datetime": local_dt.isoformat(timespec="minutes"),
        "timezone": tz_name, "latitude": lat, "longitude": lon,
        "ayanamsa": "Lahiri / Chitrapaksha", "lagna": asc,
        "moon_rashi": moon_position["rashi"],
        "positions": positions, "vimshottari_dasha": dasha, "shadbala": shadbala
    }
    chart["divisional_charts"] = {
        code: calculate_divisional_chart(chart, division, code, title, purpose)
        for code, (division, title, purpose) in DIVISIONAL_CHARTS.items()
    }
    chart["birth_time_warning"] = (
        "D60 placements are highly sensitive to birth-time accuracy. Verify the recorded time before interpreting D60."
    )
    return chart


@app.post("/api/saturn-periods")
def saturn_periods_api():
    data = request.get_json(silent=True) or {}
    try:
        moon_longitude = float(data.get("moon_longitude"))
        value = data.get("datetime") or datetime.now(ZoneInfo(data.get("timezone", "Asia/Kolkata"))).strftime("%Y-%m-%dT%H:%M")
        tz_name = data.get("timezone", "Asia/Kolkata")
        tz = ZoneInfo(tz_name)
        _, observation_utc = parse_local_datetime(value, tz_name)
        result = sade_sati_dhaiya_periods(moon_longitude, observation_utc, tz)
    except (TypeError, ValueError, ZoneInfoNotFoundError) as exc:
        return jsonify({"error": str(exc) or "Invalid natal Moon longitude."}), 400
    return jsonify(result)


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/api/positions")
def positions_api():
    value = request.args.get("datetime")
    tz_name = request.args.get("timezone", "Asia/Kolkata")
    if not value:
        value = datetime.now(ZoneInfo(tz_name)).strftime("%Y-%m-%dT%H:%M")
    try:
        local_dt, utc_dt = parse_local_datetime(value, tz_name)
        positions = calculate_positions(utc_dt)
    except (ValueError, ZoneInfoNotFoundError) as exc:
        return jsonify({"error": str(exc)}), 400
    return jsonify({
        "datetime_local": local_dt.isoformat(),
        "timezone": tz_name,
        "ayanamsa": "Lahiri / Chitrapaksha",
        "positions": positions
    })


@app.get("/api/rashi-duration")
def rashi_duration_api():
    value = request.args.get("datetime")
    tz_name = request.args.get("timezone", "Asia/Kolkata")
    try:
        if not value:
            value = datetime.now(ZoneInfo(tz_name)).strftime("%Y-%m-%dT%H:%M")
        tz = ZoneInfo(tz_name)
        local_dt, utc_dt = parse_local_datetime(value, tz_name)
        durations = calculate_rashi_durations(utc_dt, tz)
    except (ValueError, ZoneInfoNotFoundError) as exc:
        return jsonify({"error": str(exc)}), 400
    return jsonify({
        "datetime_local": local_dt.isoformat(),
        "timezone": tz_name,
        "ayanamsa": "Lahiri / Chitrapaksha",
        "durations": durations
    })


@app.post("/api/current-chart")
def current_chart_api():
    """Calculate a location-dependent current/selected-time Rashi chart."""
    data = request.get_json(silent=True) or {}
    try:
        required = ["datetime", "timezone", "latitude", "longitude"]
        if any(data.get(key) in (None, "") for key in required):
            raise ValueError("Enter observation date/time, time zone, latitude and longitude.")
        chart = calculate_birth_chart(data["datetime"], data["timezone"], data["latitude"], data["longitude"])
        chart["chart_type"] = "Current Rashi Chart"
    except (ValueError, ZoneInfoNotFoundError, TypeError) as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": f"Current chart calculation failed: {exc}"}), 400
    return jsonify(chart)


@app.post("/api/birth-chart")
def birth_chart_api():
    data = request.get_json(silent=True) or {}
    try:
        required = ["datetime", "timezone", "latitude", "longitude"]
        if any(data.get(key) in (None, "") for key in required):
            raise ValueError("Enter birth date, birth time, time zone, latitude and longitude.")
        chart = calculate_birth_chart(data["datetime"], data["timezone"], data["latitude"], data["longitude"])
    except (ValueError, ZoneInfoNotFoundError, TypeError) as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception as exc:
        return jsonify({"error": f"Birth chart calculation failed: {exc}"}), 400
    return jsonify(chart)


@app.get("/api/transits")
def transits_api():
    tz_name = request.args.get("timezone", "Asia/Kolkata")
    try:
        tz = ZoneInfo(tz_name)
        start_date = datetime.fromisoformat(request.args.get("start", ""))
        end_date = datetime.fromisoformat(request.args.get("end", ""))
        if start_date.date() > end_date.date():
            raise ValueError("Start date must be before end date.")
        if (end_date.date() - start_date.date()).days > 366:
            raise ValueError("Please select a date range of 366 days or less.")
    except (ValueError, TypeError, ZoneInfoNotFoundError):
        return jsonify({"error": "Enter valid start/end dates and time zone. Maximum range is 366 days."}), 400

    start_local = datetime(start_date.year, start_date.month, start_date.day, tzinfo=tz)
    end_local = datetime(end_date.year, end_date.month, end_date.day, 23, 59, tzinfo=tz)
    start_utc = start_local.astimezone(timezone.utc)
    end_utc = end_local.astimezone(timezone.utc)

    transit_planets = PLANETS
    events = []
    step = timedelta(hours=6)

    for name, body, sanskrit in transit_planets:
        t0 = start_utc
        lon0 = longitude_at(t0, body)
        sign0 = int(lon0 // 30)
        t = t0 + step
        while t <= end_utc + step:
            sample = min(t, end_utc)
            lon = longitude_at(sample, body)
            sign = int(lon // 30)
            if sign != sign0:
                ingress = refine_ingress(t - step, sample, body, sign0)
                local_ingress = ingress.astimezone(tz)
                events.append({
                    "planet": name,
                    "sanskrit": sanskrit,
                    "from_rashi": SIGNS[sign0],
                    "to_rashi": SIGNS[sign],
                    "datetime": local_ingress.isoformat(timespec="seconds")
                })
                sign0 = sign
            if sample >= end_utc:
                break
            t += step

    # Ketu is opposite Rahu, so its ingress happens at the same instant
    # into the sign six places opposite Rahu's destination.
    rahu_events = [e for e in events if e["planet"] == "Rahu (Mean)"]
    for event in rahu_events:
        from_index = (SIGNS.index(event["from_rashi"]) + 6) % 12
        to_index = (SIGNS.index(event["to_rashi"]) + 6) % 12
        events.append({
            "planet": "Ketu (Mean)",
            "sanskrit": "Ketu",
            "from_rashi": SIGNS[from_index],
            "to_rashi": SIGNS[to_index],
            "datetime": event["datetime"]
        })

    events.sort(key=lambda e: e["datetime"])
    return jsonify({"timezone": tz_name, "events": events})


@app.get("/health")
def health():
    return jsonify({"status": "ok"})


@app.get("/api/health")
def api_health():
    """Report whether the local Swiss Ephemeris runtime and data files are ready."""
    ephe_files = sorted(path.name for path in EPHE_DIR.glob("*.se1")) if EPHE_DIR.exists() else []
    required_files = {"sepl_18.se1", "semo_18.se1"}
    missing_files = sorted(required_files.difference(ephe_files))
    library_ready = bool(getattr(swe, "version", None))
    data_ready = not missing_files
    ready = library_ready and data_ready
    return jsonify({
        "status": "ok" if ready else "degraded",
        "ephemeris_available": ready,
        "ephemeris_version": str(getattr(swe, "version", "unknown")),
        "ephemeris_directory_exists": EPHE_DIR.is_dir(),
        "ephemeris_files": ephe_files,
        "missing_required_files": missing_files,
        "message": "Swiss Ephemeris and required planetary/lunar data files are ready." if ready else "Swiss Ephemeris runtime or required sepl_18.se1 / semo_18.se1 files are missing. Check the pysweph installation and ephe folder.",
    }), (200 if ready else 503)


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
