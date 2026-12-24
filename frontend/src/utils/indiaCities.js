export const INDIA_CENTER = [20.5937, 78.9629];
export const INDIA_BOUNDS = [
  [6.5, 68.0],
  [37.5, 97.5],
];

export const INDIA_CITIES = [
  { city: "Chennai", state: "Tamil Nadu", lat: 13.0827, lng: 80.2707 },
  { city: "Erode", state: "Tamil Nadu", lat: 11.341, lng: 77.7172 },
  { city: "Coimbatore", state: "Tamil Nadu", lat: 11.0168, lng: 76.9558 },
  { city: "Madurai", state: "Tamil Nadu", lat: 9.9252, lng: 78.1198 },
  { city: "Salem", state: "Tamil Nadu", lat: 11.6643, lng: 78.146 },
  { city: "Hosur", state: "Tamil Nadu", lat: 12.7409, lng: 77.8253 },
  { city: "Kochi", state: "Kerala", lat: 9.9312, lng: 76.2673 },
  { city: "Thiruvananthapuram", state: "Kerala", lat: 8.5241, lng: 76.9366 },
  { city: "Bengaluru", state: "Karnataka", lat: 12.9716, lng: 77.5946 },
  { city: "Mysuru", state: "Karnataka", lat: 12.2958, lng: 76.6394 },
  { city: "Hubballi", state: "Karnataka", lat: 15.3647, lng: 75.124 },
  { city: "Hyderabad", state: "Telangana", lat: 17.385, lng: 78.4867 },
  { city: "Vijayawada", state: "Andhra Pradesh", lat: 16.5062, lng: 80.648 },
  { city: "Visakhapatnam", state: "Andhra Pradesh", lat: 17.6868, lng: 83.2185 },
  { city: "Tirupati", state: "Andhra Pradesh", lat: 13.6288, lng: 79.4192 },
  { city: "Mumbai", state: "Maharashtra", lat: 19.076, lng: 72.8777 },
  { city: "Pune", state: "Maharashtra", lat: 18.5204, lng: 73.8567 },
  { city: "Nagpur", state: "Maharashtra", lat: 21.1458, lng: 79.0882 },
  { city: "Delhi", state: "Delhi", lat: 28.6139, lng: 77.209 },
  { city: "Ahmedabad", state: "Gujarat", lat: 23.0225, lng: 72.5714 },
  { city: "Jaipur", state: "Rajasthan", lat: 26.9124, lng: 75.7873 },
  { city: "Kolkata", state: "West Bengal", lat: 22.5726, lng: 88.3639 },
];

export function formatINR(val) {
  if (val == null || Number.isNaN(Number(val))) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(val));
}

export function formatDateTime(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function canManageFleet(role) {
  return ["Administrator", "Fleet Manager"].includes(role);
}

export function canDispatch(role) {
  return ["Administrator", "Fleet Manager", "Dispatcher"].includes(role);
}
