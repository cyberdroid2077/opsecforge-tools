import { afterEach, describe, expect, it } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import PasswordGeneratorTool from '../components/PasswordGeneratorTool';

afterEach(cleanup);

const shownPassword = () => screen.getByTestId('generated-password').textContent ?? '';

describe('Password generator interface', () => {
  it('does not generate anything until asked', () => {
    render(<PasswordGeneratorTool />);
    fireEvent.change(screen.getByRole('slider', { name: 'Password length' }), { target: { value: '24' } });
    expect(shownPassword()).toBe('Press Generate Password to create one.');
  });

  it('replaces the shown password when the length changes, so it matches the strength panel', () => {
    render(<PasswordGeneratorTool />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate Password' }));
    expect(shownPassword()).toHaveLength(16);

    fireEvent.change(screen.getByRole('slider', { name: 'Password length' }), { target: { value: '40' } });
    expect(shownPassword()).toHaveLength(40);
    expect(screen.getByText(/= 40 × log2\(70\)/)).toBeInTheDocument();
  });

  it('replaces the shown password when a character set is switched off', () => {
    render(<PasswordGeneratorTool />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate Password' }));

    fireEvent.click(screen.getByRole('checkbox', { name: 'Symbols' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Uppercase Letters' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Lowercase Letters' }));
    expect(shownPassword()).toMatch(/^[0-9]{16}$/);
    expect(screen.getByText(/= 16 × log2\(10\)/)).toBeInTheDocument();
  });

  it('asks for a character set when none is selected', () => {
    render(<PasswordGeneratorTool />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate Password' }));
    for (const name of ['Symbols', 'Uppercase Letters', 'Lowercase Letters', 'Numbers']) {
      fireEvent.click(screen.getByRole('checkbox', { name }));
    }
    expect(shownPassword()).toBe('Select at least one character set.');
    expect(screen.getByRole('button', { name: 'Generate Password' })).toBeDisabled();
  });
});
