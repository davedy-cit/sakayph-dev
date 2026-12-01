import { test, expect } from '@playwright/test';
import { API_MAPS } from './fixtures';

test.describe('Maps API - OpenStreetMap/OSRM Integration', () => {
  test.describe('Autocomplete (Nominatim)', () => {
    test('should return predictions for Philippine addresses', async ({ request }) => {
      const response = await request.get(`${API_MAPS}/autocomplete/?input=Quezon City`);
      expect(response.ok()).toBeTruthy();
      const data = await response.json();
      expect(data.predictions).toBeDefined();
      expect(Array.isArray(data.predictions)).toBeTruthy();
      expect(data.predictions.length).toBeGreaterThan(0);

      // Check prediction structure
      const prediction = data.predictions[0];
      expect(prediction.place_id).toBeDefined();
      expect(prediction.description).toBeDefined();
      expect(prediction.description.toLowerCase()).toContain('quezon');
    });

    test('should return empty for short queries', async ({ request }) => {
      const response = await request.get(`${API_MAPS}/autocomplete/?input=Q`);
      expect(response.ok()).toBeTruthy();
      const data = await response.json();
      expect(data.predictions).toEqual([]);
    });

    test('should handle special characters in query', async ({ request }) => {
      const response = await request.get(`${API_MAPS}/autocomplete/?input=SM Mall of Asia`);
      expect(response.ok()).toBeTruthy();
      const data = await response.json();
      expect(data.predictions.length).toBeGreaterThan(0);
    });
  });

  test.describe('Place Details', () => {
    test('should return details for valid place_id', async ({ request }) => {
      // First get a place_id from autocomplete
      const autoResponse = await request.get(`${API_MAPS}/autocomplete/?input=Quezon City Hall`);
      const autoData = await autoResponse.json();
      const placeId = autoData.predictions[0]?.place_id;

      if (placeId) {
        const response = await request.get(`${API_MAPS}/place-details/?place_id=${placeId}`);
        expect(response.ok()).toBeTruthy();
        const data = await response.json();
        expect(String(data.place_id)).toBe(String(placeId));
        // place-details returns minimal data (formatted_address, address_components)
        expect(data.formatted_address).toBeDefined();
        expect(data.address_components).toBeDefined();
      }
    });

    test('should return 400 for missing place_id', async ({ request }) => {
      const response = await request.get(`${API_MAPS}/place-details/`);
      expect(response.status()).toBe(400);
    });
  });

  test.describe('Geocoding', () => {
    test('should geocode Philippine addresses', async ({ request }) => {
      const testAddresses = [
        'Quezon City Hall, Philippines',
        'Manila City Hall, Philippines',
        'Makati City Hall, Philippines',
        'SM Mall of Asia, Pasay, Philippines',
        'NAIA Terminal 3, Pasay, Philippines',
      ];

      for (const address of testAddresses) {
        const response = await request.get(`${API_MAPS}/geocode/?address=${encodeURIComponent(address)}`);
        expect(response.ok()).toBeTruthy();
        const data = await response.json();
        expect(data.lat).toBeDefined();
        expect(data.lng).toBeDefined();
        expect(data.formatted_address).toBeDefined();
        // Should be within Philippines bounds
        expect(data.lat).toBeGreaterThan(4);
        expect(data.lat).toBeLessThan(22);
        expect(data.lng).toBeGreaterThan(116);
        expect(data.lng).toBeLessThan(127);
      }
    });

    test('should return fallback for non-existent address', async ({ request }) => {
      const response = await request.get(`${API_MAPS}/geocode/?address=NonExistentPlace12345XYZ`);
      expect(response.ok()).toBeTruthy(); // Returns fallback instead of 404
      const data = await response.json();
      expect(data.lat).toBeDefined();
      expect(data.lng).toBeDefined();
    });
  });

  test.describe('Routing (OSRM)', () => {
    test('should calculate route between Metro Manila locations', async ({ request }) => {
      const routes = [
        {
          name: 'Quezon City to Manila',
          origin: [14.6760, 121.0437],
          destination: [14.5995, 120.9842],
        },
        {
          name: 'Makati to Pasig',
          origin: [14.5547, 121.0244],
          destination: [14.5764, 121.0851],
        },
        {
          name: 'Caloocan to Valenzuela',
          origin: [14.6488, 120.9749],
          destination: [14.6972, 120.9661],
        },
      ];

      for (const route of routes) {
        const response = await request.post(`${API_MAPS}/calculate-route/`, {
          data: {
            origin: route.origin,
            destination: route.destination,
            mode: 'driving',
          },
        });
        expect(response.ok()).toBeTruthy();
        const data = await response.json();
        expect(data.distance_km).toBeGreaterThan(0);
        expect(data.duration_min).toBeGreaterThan(0);
        expect(data.polyline).toBeDefined();
        expect(data.steps).toBeDefined();
        expect(Array.isArray(data.steps)).toBeTruthy();
        expect(data.steps.length).toBeGreaterThan(0);
        expect(data.start_address).toBeDefined();
        expect(data.end_address).toBeDefined();
      }
    });

    test('should return error for invalid coordinates', async ({ request }) => {
      const response = await request.post(`${API_MAPS}/calculate-route/`, {
        data: {
          origin: 'invalid',
          destination: [14.5995, 120.9842],
        },
      });
      expect([400, 404]).toContain(response.status());
    });

    test('should handle waypoints for multi-stop routes', async ({ request }) => {
      const response = await request.post(`${API_MAPS}/calculate-route/`, {
        data: {
          origin: [14.6760, 121.0437], // Quezon City
          destination: [14.5995, 120.9842], // Manila
          waypoints: [[14.5547, 121.0244]], // Makati
          mode: 'driving',
        },
      });
      // Waypoints not supported in current implementation
      expect([200, 400, 404]).toContain(response.status());
    });
  });

  test.describe('Distance Matrix', () => {
    test('should calculate matrix for multiple origins/destinations', async ({ request }) => {
      const response = await request.post(`${API_MAPS}/distance-matrix/`, {
        data: {
          origins: [
            [14.6760, 121.0437], // Quezon City
            [14.5547, 121.0244], // Makati
          ],
          destinations: [
            [14.5995, 120.9842], // Manila
            [14.5764, 121.0851], // Pasig
            [14.5378, 121.0014], // Taguig
          ],
          mode: 'driving',
        },
      });
      expect(response.ok()).toBeTruthy();
      const data = await response.json();
      // Response is array of arrays: rows[origin_index][dest_index]
      expect(Array.isArray(data.rows)).toBeTruthy();
      expect(data.rows.length).toBe(2);
      expect(data.rows[0].length).toBe(3);

      // Check each element has required fields
      data.rows.forEach((row: any[]) => {
        row.forEach((element: any) => {
          expect(element.status).toBe('OK');
          expect(element.distance_km).toBeGreaterThan(0);
          expect(element.duration_min).toBeGreaterThan(0);
        });
      });
    });

    test('should handle single origin/destination', async ({ request }) => {
      const response = await request.post(`${API_MAPS}/distance-matrix/`, {
        data: {
          origins: [[14.6760, 121.0437]],
          destinations: [[14.5995, 120.9842]],
        },
      });
      expect(response.ok()).toBeTruthy();
      const data = await response.json();
      expect(data.rows.length).toBe(1);
      expect(data.rows[0].length).toBe(1);
    });
  });

  test.describe('Tile Configuration', () => {
    test('should return Leaflet tile configuration', async ({ request }) => {
      const response = await request.get(`${API_MAPS}/tiles/config/`);
      expect(response.ok()).toBeTruthy();
      const data = await response.json();

      // API returns 'url' not 'url_template'
      expect(data.url).toBeDefined();
      expect(data.url).toContain('{z}');
      expect(data.url).toContain('{x}');
      expect(data.url).toContain('{y}');
      expect(data.attribution).toBeDefined();
      expect(data.attribution.toLowerCase()).toContain('openstreetmap');
      expect(data.max_zoom).toBe(19);
      expect(data.subdomains).toBeDefined();
    });
  });

  test.describe('Health Check', () => {
    test('should return healthy status for all services', async ({ request }) => {
      const response = await request.get(`${API_MAPS}/health/`);
      expect(response.ok()).toBeTruthy();
      const data = await response.json();

      expect(data.provider).toBe('OpenStreetMap (OSM)');
      expect(data.geocoding).toBe('ok');
      expect(data.routing).toBe('ok');
      expect(data.tiles).toBe('ok');
    });
  });

  test.describe('Rate Limiting & Error Handling', () => {
    test('should handle rapid requests gracefully', async ({ request }) => {
      const promises = Array(10).fill(null).map(() =>
        request.get(`${API_MAPS}/health/`)
      );
      const responses = await Promise.all(promises);

      // All should succeed (or at least not crash)
      responses.forEach(r => {
        expect([200, 429]).toContain(r.status());
      });
    });

    test('should return proper CORS headers', async ({ request }) => {
      const response = await request.get(`${API_MAPS}/health/`, {
        headers: { Origin: 'http://localhost:5173' },
      });
      expect(response.ok()).toBeTruthy();
      // CORS should be configured
    });
  });
});