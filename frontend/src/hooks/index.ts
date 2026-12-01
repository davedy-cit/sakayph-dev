// Custom Hooks for Sakay.ph Frontend
import { useState, useEffect, useCallback, useRef } from 'react';
import type { PlacePrediction, PlaceDetails } from '../types';
import { mapsApi } from '../services/api';

// ==================== DEBOUNCE HOOK ====================

export function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
}

// ==================== LOCAL STORAGE HOOK ====================

export function useLocalStorage<T>(key: string, initialValue: T): [T, (value: T | ((val: T) => T)) => void] {
  const [storedValue, setStoredValue] = useState<T>(() => {
    if (typeof window === 'undefined') return initialValue;
    try {
      const item = window.localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch (error) {
      return initialValue;
    }
  });

  const setValue = useCallback((value: T | ((val: T) => T)) => {
    try {
      const valueToStore = value instanceof Function ? value(storedValue) : value;
      setStoredValue(valueToStore);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(key, JSON.stringify(valueToStore));
      }
    } catch (error) {
      console.error(`Error saving to localStorage:`, error);
    }
  }, [key, storedValue]);

  return [storedValue, setValue];
}

// ==================== PLACES AUTOCOMPLETE HOOK ====================

export function usePlacesAutocomplete(sessionToken?: string) {
  const [predictions, setPredictions] = useState<PlacePrediction[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const search = useCallback(async (input: string) => {
    if (input.length < 2) {
      setPredictions([]);
      return;
    }

    // Cancel previous request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    abortControllerRef.current = new AbortController();
    setIsLoading(true);
    setError(null);

    try {
      const response = await mapsApi.autocomplete(input, sessionToken);
      setPredictions(response.predictions);
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        setError(err.message || 'Failed to fetch predictions');
        setPredictions([]);
      }
    } finally {
      setIsLoading(false);
    }
  }, [sessionToken]);

  const clear = useCallback(() => {
    setPredictions([]);
    setError(null);
  }, []);

  return { predictions, isLoading, error, search, clear };
}

// ==================== PLACE DETAILS HOOK ====================

export function usePlaceDetails(placeId: string | null) {
  const [place, setPlace] = useState<PlaceDetails | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!placeId) {
      setPlace(null);
      return;
    }

    const fetchPlace = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const details = await mapsApi.placeDetails(placeId);
        setPlace(details);
      } catch (err: any) {
        setError(err.message || 'Failed to fetch place details');
      } finally {
        setIsLoading(false);
      }
    };

    fetchPlace();
  }, [placeId]);

  return { place, isLoading, error };
}

// ==================== GEOLOCATION HOOK ====================

export function useGeolocation() {
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const getCurrentLocation = useCallback((): Promise<{ lat: number; lng: number }> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported'));
        return;
      }

      setIsLoading(true);
      setError(null);

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const coords = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          };
          setLocation(coords);
          setIsLoading(false);
          resolve(coords);
        },
        (err) => {
          setError(err.message);
          setIsLoading(false);
          reject(err);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 }
      );
    });
  }, []);

  const watchLocation = useCallback((onUpdate: (coords: { lat: number; lng: number }) => void) => {
    if (!navigator.geolocation) return null;

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const coords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setLocation(coords);
        onUpdate(coords);
      },
      (err) => setError(err.message),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  return { location, error, isLoading, getCurrentLocation, watchLocation };
}

// ==================== FORM HOOK ====================

export function useForm<T extends Record<string, any>>(initialValues: T) {
  const [values, setValues] = useState<T>(initialValues);
  const [errors, setErrors] = useState<Partial<Record<keyof T, string>>>({});
  const [touched, setTouched] = useState<Partial<Record<keyof T, boolean>>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const setFieldValue = useCallback((field: keyof T, value: any) => {
    setValues((prev) => ({ ...prev, [field]: value }));
  }, []);

  const setFieldError = useCallback((field: keyof T, error: string) => {
    setErrors((prev) => ({ ...prev, [field]: error }));
  }, []);

  const setFieldTouched = useCallback((field: keyof T, isTouched: boolean = true) => {
    setTouched((prev) => ({ ...prev, [field]: isTouched }));
  }, []);

  const validateField = useCallback((field: keyof T, value: any, validators?: ((val: any) => string | undefined)[]) => {
    if (validators) {
      for (const validator of validators) {
        const error = validator(value);
        if (error) {
          setFieldError(field, error);
          return false;
        }
      }
    }
    setFieldError(field, '');
    return true;
  }, [setFieldError]);

  const handleChange = useCallback((field: keyof T) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const target = e.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    const value = target instanceof HTMLInputElement && target.type === 'checkbox' ? target.checked : target.value;
    setFieldValue(field, value);
  }, [setFieldValue]);

  const handleBlur = useCallback((field: keyof T) => () => {
    setFieldTouched(field, true);
  }, [setFieldTouched]);

  const resetForm = useCallback((newValues?: Partial<T>) => {
    setValues(newValues ? { ...initialValues, ...newValues } : initialValues);
    setErrors({});
    setTouched({});
  }, [initialValues]);

  const validateAll = useCallback((validators: Record<keyof T, ((val: any) => string | undefined)[]>): boolean => {
    let isValid = true;
    const newErrors: Partial<Record<keyof T, string>> = {};

    (Object.keys(values) as Array<keyof T>).forEach((field) => {
      const fieldValidators = validators[field];
      if (fieldValidators) {
        for (const validator of fieldValidators) {
          const error = validator(values[field]);
          if (error) {
            newErrors[field] = error;
            isValid = false;
            break;
          }
        }
      }
    });

    setErrors(newErrors);
    setTouched(Object.keys(values).reduce((acc, key) => ({ ...acc, [key]: true }), {} as Partial<Record<keyof T, boolean>>));
    return isValid;
  }, [values]);

  return {
    values,
    errors,
    touched,
    isSubmitting,
    setIsSubmitting,
    setFieldValue,
    setFieldError,
    setFieldTouched,
    validateField,
    handleChange,
    handleBlur,
    resetForm,
    validateAll,
  };
}

// ==================== FILE UPLOAD HOOK ====================

export function useFileUpload() {
  const [files, setFiles] = useState<Record<string, File>>({});
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const addFile = useCallback((field: string, file: File, maxSize: number = 10 * 1024 * 1024, allowedTypes: string[] = ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf']) => {
    // Validate file size
    if (file.size > maxSize) {
      setErrors((prev) => ({ ...prev, [field]: `File size must be less than ${maxSize / (1024 * 1024)}MB` }));
      return false;
    }

    // Validate file type
    if (!allowedTypes.includes(file.type)) {
      setErrors((prev) => ({ ...prev, [field]: 'Invalid file type. Allowed: JPEG, PNG, PDF' }));
      return false;
    }

    setFiles((prev) => ({ ...prev, [field]: file }));
    setErrors((prev) => ({ ...prev, [field]: '' }));

    // Create preview for images
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (e) => {
        setPreviews((prev) => ({ ...prev, [field]: e.target?.result as string }));
      };
      reader.readAsDataURL(file);
    }

    return true;
  }, []);

  const removeFile = useCallback((field: string) => {
    setFiles((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setPreviews((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }, []);

  const getFile = useCallback((field: string) => files[field], [files]);
  const getPreview = useCallback((field: string) => previews[field], [previews]);
  const getError = useCallback((field: string) => errors[field], [errors]);

  const clearAll = useCallback(() => {
    setFiles({});
    setPreviews({});
    setErrors({});
  }, []);

  return {
    files,
    previews,
    errors,
    addFile,
    removeFile,
    getFile,
    getPreview,
    getError,
    clearAll,
  };
}

// ==================== MEDIA QUERY HOOK ====================

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const media = window.matchMedia(query);
    if (media.matches !== matches) {
      setMatches(media.matches);
    }

    const listener = (event: MediaQueryListEvent) => setMatches(event.matches);
    media.addEventListener('change', listener);

    return () => media.removeEventListener('change', listener);
  }, [matches, query]);

  return matches;
}

// ==================== CLICK OUTSIDE HOOK ====================

export function useClickOutside(ref: React.RefObject<HTMLElement | null>, handler: () => void) {
  useEffect(() => {
    const listener = (event: MouseEvent | TouchEvent) => {
      if (!ref.current || ref.current.contains(event.target as Node)) {
        return;
      }
      handler();
    };

    document.addEventListener('mousedown', listener);
    document.addEventListener('touchstart', listener);

    return () => {
      document.removeEventListener('mousedown', listener);
      document.removeEventListener('touchstart', listener);
    };
  }, [ref, handler]);
}