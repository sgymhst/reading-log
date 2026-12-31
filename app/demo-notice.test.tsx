// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DemoNotice } from "./demo-notice";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("試用版の注意", () => {
  it("指定してビルドした版では、記録が消えることと個人情報を入れないことを伝える", () => {
    vi.stubEnv("NEXT_PUBLIC_DEMO_NOTICE", "1");
    const { container } = render(<DemoNotice />);
    expect(container).toHaveTextContent("試用版です。記録は後で消えます。個人情報は入力しないでください。");
  });

  it("指定が無ければ、何も出さない", () => {
    vi.stubEnv("NEXT_PUBLIC_DEMO_NOTICE", "");
    const { container } = render(<DemoNotice />);
    expect(container).toBeEmptyDOMElement();
  });
});
