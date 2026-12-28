// How far ahead an event can be scheduled. The backend enforces the same number.
export const MAX_DAYS_AHEAD = 60;

export const lastEventDate = () => new Date(Date.now() + MAX_DAYS_AHEAD * 864e5);
