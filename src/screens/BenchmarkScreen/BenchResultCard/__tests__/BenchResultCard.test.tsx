import React from 'react';
import {Linking, Alert} from 'react-native';
import {fireEvent, render} from '../../../../../jest/test-utils';
import {BenchResultCard} from '../BenchResultCard';
import {BenchmarkResult, CacheType} from '../../../../utils/types';

// Mock Linking - need to spy on the actual Linking object
const mockOpenURL = jest.fn().mockImplementation(() => Promise.resolve());
jest.spyOn(Linking, 'openURL').mockImplementation(mockOpenURL);

// Mock Alert
jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());

describe('BenchResultCard', () => {
  const mockResult: BenchmarkResult = {
    config: {
      pp: 1,
      tg: 1,
      pl: 512,
      nr: 3,
      label: 'Default',
    },
    modelDesc: 'Test Model',
    modelSize: 1000 * 1000 * 500, // 500 MB
    modelNParams: 7000000000, // 7B
    ppAvg: 20.5,
    ppStd: 1.2,
    tgAvg: 30.5,
    tgStd: 2.1,
    timestamp: new Date().toISOString(),
    modelId: 'test-model-id',
    modelName: 'Test Model',
    filename: 'test-model.gguf',
    uuid: 'test-uuid',
    oid: 'model-oid', // This is needed for sharing
    initSettings: {
      version: '2.0',
      n_ctx: 2048,
      n_batch: 512,
      n_ubatch: 128,
      n_threads: 4,
      n_gpu_layers: 20,
      flash_attn_type: 'auto',
      cache_type_k: CacheType.F16,
      cache_type_v: CacheType.F16,
      use_mmap: 'true' as const,
      use_mlock: false,
    },
    wallTimeMs: 5000, // 5 seconds
    peakMemoryUsage: {
      total: 8 * 1000 * 1000 * 1000, // 8 GB
      used: 4 * 1000 * 1000 * 1000, // 4 GB
      percentage: 50,
    },
  };

  const mockOnDelete = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders benchmark result data correctly', () => {
    const {getByText} = render(
      <BenchResultCard result={mockResult} onDelete={mockOnDelete} />,
    );

    // Model info
    expect(getByText('Test Model')).toBeTruthy();
    expect(getByText(/500 MB/)).toBeTruthy();
    expect(getByText(/7B params/)).toBeTruthy();

    // Benchmark results
    expect(getByText('20.50 t/s')).toBeTruthy();
    expect(getByText('30.50 t/s')).toBeTruthy();

    // Configuration
    expect(getByText(/PP: 1 • TG: 1 • PL: 512 • Rep: 3/)).toBeTruthy();

    // Memory & time
    expect(getByText('5s')).toBeTruthy();
    expect(getByText('50.0%')).toBeTruthy();
    expect(getByText(/4 GB \/ 8 GB/)).toBeTruthy();
  });

  it('formats different durations correctly', () => {
    // Test with milliseconds
    const shortResult = {...mockResult, wallTimeMs: 500};
    const {getByText, rerender} = render(
      <BenchResultCard result={shortResult} onDelete={mockOnDelete} />,
    );
    expect(getByText('500ms')).toBeTruthy();

    // Test with seconds
    const secondsResult = {...mockResult, wallTimeMs: 3500};
    rerender(
      <BenchResultCard result={secondsResult} onDelete={mockOnDelete} />,
    );
    expect(getByText('3s')).toBeTruthy();

    // Test with minutes and seconds
    const minutesResult = {...mockResult, wallTimeMs: 125000}; // 2m 5s
    rerender(
      <BenchResultCard result={minutesResult} onDelete={mockOnDelete} />,
    );
    expect(getByText('2m 5s')).toBeTruthy();
  });

  it('handles delete button press', () => {
    const {getByTestId} = render(
      <BenchResultCard result={mockResult} onDelete={mockOnDelete} />,
    );

    const deleteButton = getByTestId('delete-result-button');
    fireEvent.press(deleteButton);

    expect(mockOnDelete).toHaveBeenCalledWith(mockResult.timestamp);
  });
});
