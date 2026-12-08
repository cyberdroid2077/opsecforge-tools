import { afterEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import JsonBeautifierTool from '../components/JsonBeautifierTool';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const inputPlaceholder = /Paste raw JSON here/;
const outputPlaceholder = /Formatted or minified JSON will appear here/;

function paste(text: string) {
  fireEvent.change(screen.getByPlaceholderText(inputPlaceholder), { target: { value: text } });
}

describe('JSON beautifier tool', () => {
  it('shows line, column, the fix and the offending line for a syntax error', () => {
    render(<JsonBeautifierTool />);
    paste('{\n  "a": 1,\n}');
    fireEvent.click(screen.getByRole('button', { name: /Format \/ Beautify/ }));

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Line 2, column 9: Trailing comma before "}"');
    expect(alert).toHaveTextContent('Delete the comma after the last member.');
    expect(alert.querySelector('pre')?.textContent).toBe('  "a": 1,\n        ^');
    expect(screen.getByPlaceholderText(outputPlaceholder)).toHaveValue('');
  });

  it('copies tokens as written and lists duplicate keys and inexact numbers', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    render(<JsonBeautifierTool />);
    paste('{"id":12345678901234567890,"a":1,"a":2,"huge":1e400,"price":10.50}');
    fireEvent.click(screen.getByRole('button', { name: /Format \/ Beautify/ }));

    expect(screen.getByPlaceholderText(outputPlaceholder)).toHaveValue(
      '{\n  "id": 12345678901234567890,\n  "a": 1,\n  "a": 2,\n  "huge": 1e400,\n  "price": 10.50\n}',
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    const notices = screen.getAllByRole('status');
    expect(notices).toHaveLength(2);
    expect(notices[0]).toHaveTextContent('$.a on line 1 (first on line 1)');
    expect(notices[0]).toHaveTextContent('RFC 8259 says the behavior is unpredictable');
    expect(notices[1]).toHaveTextContent('12345678901234567890 → 12345678901234567000');
    expect(notices[1]).toHaveTextContent('1e400 → null');
    expect(notices[1]).not.toHaveTextContent('10.50');

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('minifies, and tells the user when a byte order mark was removed', () => {
    render(<JsonBeautifierTool />);
    paste('﻿{ "a" : [ 1 , 2 ] }');
    fireEvent.click(screen.getByRole('button', { name: 'Minify' }));

    expect(screen.getByPlaceholderText(outputPlaceholder)).toHaveValue('{"a":[1,2]}');
    expect(screen.getByRole('status')).toHaveTextContent('byte order mark (U+FEFF)');
  });

  it('clears the error and the notices when the input changes or is cleared', () => {
    render(<JsonBeautifierTool />);
    paste('[1e400,');
    fireEvent.click(screen.getByRole('button', { name: /Format \/ Beautify/ }));
    expect(screen.getByRole('alert')).toBeInTheDocument();

    paste('[1e400]');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Format \/ Beautify/ }));
    expect(screen.getByRole('status')).toHaveTextContent('1e400 → null');

    paste('[1e400, 2]');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Format \/ Beautify/ }));
    expect(screen.getByRole('status')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Clear/ }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText(inputPlaceholder)).toHaveValue('');
  });

  it('shows the empty-input message without a position', () => {
    render(<JsonBeautifierTool />);
    fireEvent.click(screen.getByRole('button', { name: 'Minify' }));
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Paste JSON into the input panel before running a transform.');
    expect(alert).not.toHaveTextContent('Line 1');
    expect(alert.querySelector('pre')).toBeNull();
  });
});
