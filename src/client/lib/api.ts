import { showToast } from '@devvit/web/client';

/** Calls the Keydle server. Throws an Error with a readable message on failure. */
export const request = async <T>(path: string, body?: unknown): Promise<T> => {
  const response = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? null : JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      data && typeof data.message === 'string'
        ? data.message
        : `Something went wrong (${response.status}).`;
    throw new Error(message);
  }
  return data;
};

/** Shows a Reddit toast; falls back to the console outside Reddit. */
export const toast = (text: string): void => {
  try {
    showToast(text);
  } catch {
    console.info(text);
  }
};

export const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : 'Something went wrong.';
