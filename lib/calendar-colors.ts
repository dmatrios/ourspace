export const eventColors = [
  ['1', 'Lavanda', '#a4bdfc'], ['2', 'Menta', '#7ae7bf'], ['3', 'Uva', '#dbadff'],
  ['4', 'Coral', '#ff887c'], ['5', 'Amarillo', '#fbd75b'], ['6', 'Naranja', '#ffb878'],
  ['7', 'Turquesa', '#46d6db'], ['8', 'Gris', '#e1e1e1'], ['9', 'Azul', '#5484ed'],
  ['10', 'Verde', '#51b749'], ['11', 'Rojo', '#dc2127'],
] as const;

export function eventColor(id?: string | null) {
  return eventColors.find(([key]) => key === id)?.[2];
}

export function nearestColor(hex?: string | null) {
  if (!hex || !/^#[a-f\d]{6}$/i.test(hex)) return undefined;
  const distance = (value: string) => [1, 3, 5].reduce((sum, i) =>
    sum + (parseInt(hex.slice(i, i + 2), 16) - parseInt(value.slice(i, i + 2), 16)) ** 2, 0);
  return eventColors.reduce((best, next) => distance(next[2]) < distance(best[2]) ? next : best)[0];
}
