export interface CityCoords {
  city: string;
  state: string;
  lat: number;
  lon: number;
  tier: number;
}

/**
 * Reference coordinates for Indian cities and Tamil Nadu districts.
 * Location priority tiers:
 * 1: Coimbatore
 * 2: Tiruppur
 * 3: Erode
 * 4: Nearby districts in Tamil Nadu
 * 5: Other Indian cities
 * 6: Online / remote events (or unknown location)
 */
export const KNOWN_CITIES: CityCoords[] = [
  // Priority 1–3
  { city: "Coimbatore", state: "Tamil Nadu", lat: 11.0168, lon: 76.9558, tier: 1 },
  { city: "Tiruppur", state: "Tamil Nadu", lat: 11.1085, lon: 77.3411, tier: 2 },
  { city: "Tirupur", state: "Tamil Nadu", lat: 11.1085, lon: 77.3411, tier: 2 },
  { city: "Erode", state: "Tamil Nadu", lat: 11.341, lon: 77.7172, tier: 3 },

  // Priority 4 — Nearby districts in Tamil Nadu
  { city: "Salem", state: "Tamil Nadu", lat: 11.6643, lon: 78.146, tier: 4 },
  { city: "Pollachi", state: "Tamil Nadu", lat: 10.6589, lon: 77.0087, tier: 4 },
  { city: "Karur", state: "Tamil Nadu", lat: 10.9601, lon: 78.0766, tier: 4 },
  { city: "Namakkal", state: "Tamil Nadu", lat: 11.2189, lon: 78.1674, tier: 4 },
  { city: "Ooty", state: "Tamil Nadu", lat: 11.4102, lon: 76.695, tier: 4 },
  { city: "Nilgiris", state: "Tamil Nadu", lat: 11.4102, lon: 76.695, tier: 4 },
  { city: "Dindigul", state: "Tamil Nadu", lat: 10.3624, lon: 77.9695, tier: 4 },
  { city: "Dharmapuri", state: "Tamil Nadu", lat: 12.1211, lon: 78.1582, tier: 4 },
  { city: "Krishnagiri", state: "Tamil Nadu", lat: 12.5186, lon: 78.2137, tier: 4 },
  { city: "Gobichettipalayam", state: "Tamil Nadu", lat: 11.454, lon: 77.442, tier: 4 },
  { city: "Perundurai", state: "Tamil Nadu", lat: 11.2756, lon: 77.583, tier: 4 },
  { city: "Sathyamangalam", state: "Tamil Nadu", lat: 11.5052, lon: 77.2375, tier: 4 },
  { city: "Mettupalayam", state: "Tamil Nadu", lat: 11.2995, lon: 76.9396, tier: 4 },
  { city: "Udumalpet", state: "Tamil Nadu", lat: 10.5881, lon: 77.2478, tier: 4 },
  { city: "Avinashi", state: "Tamil Nadu", lat: 11.1927, lon: 77.2686, tier: 4 },
  { city: "Madurai", state: "Tamil Nadu", lat: 9.9252, lon: 78.1198, tier: 4 },
  { city: "Tiruchirappalli", state: "Tamil Nadu", lat: 10.7905, lon: 78.7047, tier: 4 },
  { city: "Trichy", state: "Tamil Nadu", lat: 10.7905, lon: 78.7047, tier: 4 },
  { city: "Thanjavur", state: "Tamil Nadu", lat: 10.787, lon: 79.1378, tier: 4 },
  { city: "Vellore", state: "Tamil Nadu", lat: 12.9165, lon: 79.1325, tier: 4 },
  { city: "Chennai", state: "Tamil Nadu", lat: 13.0827, lon: 80.2707, tier: 4 },
  { city: "Kanchipuram", state: "Tamil Nadu", lat: 12.8342, lon: 79.7036, tier: 4 },
  { city: "Tirunelveli", state: "Tamil Nadu", lat: 8.7139, lon: 77.7567, tier: 4 },
  { city: "Thoothukudi", state: "Tamil Nadu", lat: 8.7642, lon: 78.1348, tier: 4 },
  { city: "Nagercoil", state: "Tamil Nadu", lat: 8.1833, lon: 77.4119, tier: 4 },
  { city: "Hosur", state: "Tamil Nadu", lat: 12.7409, lon: 77.8253, tier: 4 },
  { city: "Sivakasi", state: "Tamil Nadu", lat: 9.4533, lon: 77.7989, tier: 4 },
  { city: "Kumbakonam", state: "Tamil Nadu", lat: 10.9602, lon: 79.3845, tier: 4 },

  // Priority 5 — Other Indian cities
  { city: "Bengaluru", state: "Karnataka", lat: 12.9716, lon: 77.5946, tier: 5 },
  { city: "Bangalore", state: "Karnataka", lat: 12.9716, lon: 77.5946, tier: 5 },
  { city: "Mysuru", state: "Karnataka", lat: 12.2958, lon: 76.6394, tier: 5 },
  { city: "Kochi", state: "Kerala", lat: 9.9312, lon: 76.2673, tier: 5 },
  { city: "Palakkad", state: "Kerala", lat: 10.7867, lon: 76.6548, tier: 5 },
  { city: "Thrissur", state: "Kerala", lat: 10.5276, lon: 76.2144, tier: 5 },
  { city: "Thiruvananthapuram", state: "Kerala", lat: 8.5241, lon: 76.9366, tier: 5 },
  { city: "Hyderabad", state: "Telangana", lat: 17.385, lon: 78.4867, tier: 5 },
  { city: "Pune", state: "Maharashtra", lat: 18.5204, lon: 73.8567, tier: 5 },
  { city: "Mumbai", state: "Maharashtra", lat: 19.076, lon: 72.8777, tier: 5 },
  { city: "Delhi", state: "Delhi", lat: 28.6139, lon: 77.209, tier: 5 },
  { city: "New Delhi", state: "Delhi", lat: 28.6139, lon: 77.209, tier: 5 },
  { city: "Noida", state: "Uttar Pradesh", lat: 28.5355, lon: 77.391, tier: 5 },
  { city: "Gurugram", state: "Haryana", lat: 28.4595, lon: 77.0266, tier: 5 },
  { city: "Kolkata", state: "West Bengal", lat: 22.5726, lon: 88.3639, tier: 5 },
  { city: "Ahmedabad", state: "Gujarat", lat: 23.0225, lon: 72.5714, tier: 5 },
  { city: "Jaipur", state: "Rajasthan", lat: 26.9124, lon: 75.7873, tier: 5 },
  { city: "Chandigarh", state: "Chandigarh", lat: 30.7333, lon: 76.7794, tier: 5 },
  { city: "Visakhapatnam", state: "Andhra Pradesh", lat: 17.6868, lon: 83.2185, tier: 5 },
  { city: "Amaravati", state: "Andhra Pradesh", lat: 16.5131, lon: 80.5165, tier: 5 },
  { city: "Puducherry", state: "Puducherry", lat: 11.9416, lon: 79.8083, tier: 5 },
];

export const BASE_CITY_PRESETS = [
  { city: "Coimbatore", state: "Tamil Nadu", lat: 11.0168, lon: 76.9558 },
  { city: "Tiruppur", state: "Tamil Nadu", lat: 11.1085, lon: 77.3411 },
  { city: "Erode", state: "Tamil Nadu", lat: 11.341, lon: 77.7172 },
  { city: "Salem", state: "Tamil Nadu", lat: 11.6643, lon: 78.146 },
  { city: "Chennai", state: "Tamil Nadu", lat: 13.0827, lon: 80.2707 },
  { city: "Madurai", state: "Tamil Nadu", lat: 9.9252, lon: 78.1198 },
  { city: "Tiruchirappalli", state: "Tamil Nadu", lat: 10.7905, lon: 78.7047 },
  { city: "Bengaluru", state: "Karnataka", lat: 12.9716, lon: 77.5946 },
  { city: "Kochi", state: "Kerala", lat: 9.9312, lon: 76.2673 },
];

export function lookupCityCoords(
  city?: string | null,
  fullText?: string | null
): CityCoords | null {
  const haystack = `${city ?? ""} ${fullText ?? ""}`.toLowerCase();
  if (!haystack.trim()) return null;

  // Exact city match first
  if (city) {
    const cleanCity = city.trim().toLowerCase();
    const exact = KNOWN_CITIES.find((c) => c.city.toLowerCase() === cleanCity);
    if (exact) return exact;
  }

  for (const entry of KNOWN_CITIES) {
    if (haystack.includes(entry.city.toLowerCase())) {
      return entry;
    }
  }
  return null;
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  // Multiply by 1.22 rough road-winding factor for practical Tamil Nadu travel estimate
  return Math.round(R * c * 1.22 * 10) / 10;
}

export function estimateTravelMinutes(distanceKm: number): number {
  if (distanceKm <= 0) return 0;
  // Assume ~35 km/h in city (<30km), ~50 km/h highway for longer distances
  const speed = distanceKm < 30 ? 35 : 50;
  return Math.max(10, Math.round((distanceKm / speed) * 60));
}

export function buildMapsUrl(params: {
  venue?: string | null;
  college?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  existingUrl?: string | null;
}): string | null {
  if (params.existingUrl && params.existingUrl.startsWith("http")) {
    return params.existingUrl;
  }
  const parts = [params.venue, params.college, params.address, params.city, params.state]
    .filter(Boolean)
    .map((p) => p!.trim());
  if (parts.length === 0) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parts.join(", "))}`;
}

export function computeLocationMetrics(params: {
  baseCity: string;
  baseLat: number;
  baseLon: number;
  mode?: string | null;
  city?: string | null;
  state?: string | null;
  venue?: string | null;
  college?: string | null;
  fullAddress?: string | null;
  existingMapsUrl?: string | null;
}): {
  latitude: number | null;
  longitude: number | null;
  distanceKm: number | null;
  estimatedTravelMinutes: number | null;
  locationPriorityTier: number;
  mapsUrl: string | null;
} {
  const mode = (params.mode || "unknown").toLowerCase();
  if (mode === "online") {
    return {
      latitude: null,
      longitude: null,
      distanceKm: null,
      estimatedTravelMinutes: null,
      locationPriorityTier: 6,
      mapsUrl: null,
    };
  }

  const found = lookupCityCoords(
    params.city,
    `${params.venue ?? ""} ${params.college ?? ""} ${params.fullAddress ?? ""}`
  );

  const mapsUrl = buildMapsUrl({
    venue: params.venue,
    college: params.college,
    address: params.fullAddress,
    city: params.city ?? found?.city,
    state: params.state ?? found?.state,
    existingUrl: params.existingMapsUrl,
  });

  if (!found) {
    const isTamilNadu = (params.state ?? "").toLowerCase().includes("tamil");
    return {
      latitude: null,
      longitude: null,
      distanceKm: null,
      estimatedTravelMinutes: null,
      locationPriorityTier: isTamilNadu ? 4 : 5,
      mapsUrl,
    };
  }

  const isSameAsBase = found.city.toLowerCase() === params.baseCity.toLowerCase();
  const distanceKm = isSameAsBase
    ? 8
    : haversineDistanceKm(params.baseLat, params.baseLon, found.lat, found.lon);

  return {
    latitude: found.lat,
    longitude: found.lon,
    distanceKm,
    estimatedTravelMinutes: estimateTravelMinutes(distanceKm),
    locationPriorityTier: found.tier,
    mapsUrl,
  };
}

export function formatTravelTime(minutes: number | null): string {
  if (minutes === null || minutes === undefined) return "Unknown";
  if (minutes < 60) return `~${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `~${hrs}h ${mins}m` : `~${hrs}h`;
}

export function locationTierLabel(tier: number): string {
  switch (tier) {
    case 1:
      return "Priority 1 · Coimbatore";
    case 2:
      return "Priority 2 · Tiruppur";
    case 3:
      return "Priority 3 · Erode";
    case 4:
      return "Priority 4 · Tamil Nadu";
    case 5:
      return "Priority 5 · India";
    default:
      return "Online / Unspecified";
  }
}
