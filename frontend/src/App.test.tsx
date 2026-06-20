import React from 'react';
import { render, screen } from '@testing-library/react';
import App from './App';

test('renders the video editing workspace', () => {
  render(<App />);

  expect(screen.getByRole('heading', { name: '影片切片編輯器' })).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: '影片路徑' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '載入影片' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '一次輸出所有切片' })).toBeDisabled();
});
