// Today's date in Sri Lanka, as YYYY-MM-DD, so ages and daily limits follow the local day.
export function slDay(at = new Date()) {
  return at.toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
}

export function ageOn(birthDate: string, day: string) {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [y, m, d] = day.split('-').map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}
