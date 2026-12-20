// The ChatGPT hand-off. The instructions themselves are written by the API
// (one set per kind of item), so there is no prompt text in the page.
export const CHATGPT_URL = 'https://chatgpt.com/';

// Copies text, with a fallback for pages where the clipboard API is blocked.
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}
