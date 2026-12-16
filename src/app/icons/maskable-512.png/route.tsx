import { renderIcon } from "../render-icon";

export function GET() {
  return renderIcon(512, { maskable: true });
}
