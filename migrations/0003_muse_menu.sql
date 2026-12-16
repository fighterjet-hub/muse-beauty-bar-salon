-- Keep the old service records for appointment history.
UPDATE services SET active = 0 WHERE id IN (1, 3, 4, 5, 6);
INSERT INTO services (name, duration, price, color, category) VALUES
  ('Classic Pedicure', 35, 35, '#35604b', 'Feet'),
  ('Luxury Spa Pedicure', 75, 80, '#784326', 'Feet'),
  ('Russian Manicure', 75, 80, '#91395b', 'Hands'),
  ('French Manicure', 45, 35, '#865571', 'Hands');
