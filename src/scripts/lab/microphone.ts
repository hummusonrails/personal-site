// An original routing exercise inspired by the move callback in a Ruby bot.
// The Ruby program sees the seat and goal. It returns one direction at a time.
export type Seat = readonly [number, number];
export const origin: Seat = [1, 4];
export const rooms: { name: string; seats: Seat[] }[] = [
  { name: 'One question', seats: [[7, 1]] },
  { name: 'Return trip', seats: [[7, 1], [2, 1]] },
  { name: 'Full room', seats: [[7, 1], [3, 3], [1, 0], [8, 4]] },
];
export const starter = `def move(x, y, to_x, to_y)
  return :right if x < to_x
  :up
end`;

export const solution = starter.replace('  :up', `  return :left if x > to_x
  return :down if y < to_y
  :up`);

export function rubyProgram(method: string, seats: Seat[]) {
  return method + `

x, y = ${JSON.stringify(origin)}
seats = ${JSON.stringify(seats)}
path = ""
48.times do
  break if seats.empty?
  case move(x, y, seats[0][0], seats[0][1])
  when :right then x += 1; path << "R"
  when :left  then x -= 1; path << "L"
  when :up    then y -= 1; path << "U"
  when :down  then y += 1; path << "D"
  else raise "Return :up, :down, :left or :right"
  end
  break if x < 0 || x > 9 || y < 0 || y > 4
  seats.shift if seats[0] == [x, y]
end
path`;
}

export function runRuby(instance: WebAssembly.Instance, source: string) {
  const vm = instance.exports as {
    memory: WebAssembly.Memory; _initialize(): void;
    input(): number; result(): number; run(length: number): number;
  };
  const bytes = new TextEncoder().encode(source);
  if (bytes.length > 8192) throw Error('Try a shorter method.');
  vm._initialize();
  new Uint8Array(vm.memory.buffer, vm.input(), bytes.length).set(bytes);
  const code = vm.run(bytes.length);
  const buffer = new Uint8Array(vm.memory.buffer, vm.result(), 512);
  const result = new TextDecoder().decode(buffer.subarray(0, buffer.indexOf(0)));
  if (code === 1) throw Error(result.replace(/^#<(.+)>$/s, '$1'));
  if (code !== 0 || !/^[RLUD]{1,48}$/.test(result)) throw Error('Return a direction from move.');
  return result;
}

// The host replays a bounded sequence of moves. Only the host can decide
// where the microphone goes and whether it reached every listener.
export function traceRoom(seats: Seat[], moves: string) {
  let [x, y] = origin;
  let reached = 0;
  const trail = [{ x, y, reached }];
  for (const direction of moves) {
    x += Number(direction === 'R') - Number(direction === 'L');
    y += Number(direction === 'D') - Number(direction === 'U');
    if (x < 0 || y < 0 || x > 9 || y > 4) {
      return { trail, message: 'That move left the room. Try changing direction.' };
    }
    if (x === seats[reached][0] && y === seats[reached][1]) reached++;
    trail.push({ x, y, reached });
    if (reached === seats.length) {
      const people = reached === 1 ? 'One question answered' : 'All ' + reached + ' questions answered';
      return { trail, message: people + ' in ' + (trail.length - 1) + ' moves.' };
    }
  }
  const message = moves.length ? 'Move limit reached. Is the mic going in circles?' : 'Run your method to move the mic.';
  return { trail, message };
}
