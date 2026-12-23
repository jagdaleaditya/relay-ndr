// Pilot-city guard. Unknown prefixes still require the authoritative TMS check.
const pilot: Record<string, string> = {
  "560": "Bengaluru",
  "600": "Chennai",
  "641": "Coimbatore",
  "110": "Delhi",
  "500": "Hyderabad",
  "302": "Jaipur",
  "226": "Lucknow",
  "400": "Mumbai",
  "800": "Patna",
  "411": "Pune",
};
export function matchesPilotCity(city: string, pin: string) {
  const candidate = pilot[pin.slice(0, 3)];
  return (
    !candidate || !Object.values(pilot).includes(city) || candidate === city
  );
}
