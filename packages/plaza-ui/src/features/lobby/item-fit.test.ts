import { expect, test } from "vite-plus/test";
import { solidBox } from "./item-fit";

test("the solid box leaves out clear pixels and faint shadows", () => {
  const side = 6;
  const data = new Uint8ClampedArray(side * side * 4);
  const put = (x: number, y: number, alpha: number) => (data[(y * side + x) * 4 + 3] = alpha);
  expect(solidBox(data, side)).toBeNull();
  put(0, 0, 20);
  put(2, 1, 255);
  put(4, 3, 200);
  expect(solidBox(data, side)).toEqual({ left: 2, top: 1, right: 5, bottom: 4 });
});
