// PaymentMethodSelector Component Tests - Feature #6 Step 6.11

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PaymentMethodSelector } from '../../components/common/PaymentMethodSelector';
import type { PaymentMethod } from '../../types';

const renderSelector = (value: PaymentMethod = 'wallet', onChange?: (method: PaymentMethod) => void) =>
  render(
    <PaymentMethodSelector value={value} onChange={onChange || (() => {})} />
  );

describe('PaymentMethodSelector', () => {
  it('renders all payment method options', () => {
    renderSelector();

    expect(screen.getByRole('button', { name: /Wallet Balance/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /GCash/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Maya/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Credit\/Debit Card/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: (name) => name.includes('Cash') && !name.includes('GCash') })).toBeInTheDocument();
  });

  it('calls onChange when a payment method is selected', () => {
    const onChange = vi.fn();
    renderSelector('wallet', onChange);

    fireEvent.click(screen.getByRole('button', { name: /GCash/ }));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('gcash');
  });

  it('highlights the selected payment method', () => {
    renderSelector('gcash');

    const gcashButton = screen.getByRole('button', { name: /GCash/ });
    expect(gcashButton).toHaveClass('border-sakay-green');
    expect(gcashButton).toHaveClass('bg-green-50');

    const walletButton = screen.getByRole('button', { name: /Wallet Balance/ });
    expect(walletButton).not.toHaveClass('border-sakay-green');
  });
});
