export function createParrotFlight() {
  return { perch: 'tree', destination: 'tree', elapsed: 0 };
}

export function callParrot(flight, destination, canLand) {
  if (destination !== 'tree' && destination !== 'shoulder') return false;
  if (destination === flight.destination || (destination === 'shoulder' && !canLand)) return false;
  flight.destination = destination;
  flight.perch = null;
  flight.elapsed = 0;
  return true;
}

export function stepParrotFlight(flight, seconds, duration) {
  if (flight.perch) return 1;
  flight.elapsed = Math.min(duration, flight.elapsed + seconds);
  if (flight.elapsed === duration) flight.perch = flight.destination;
  return flight.elapsed / duration;
}
