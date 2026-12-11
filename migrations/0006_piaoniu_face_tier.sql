ALTER TABLE piaoniu_price_observations ADD COLUMN face_hkd INTEGER CHECK(face_hkd IS NULL OR (typeof(face_hkd) = 'integer' AND face_hkd BETWEEN 1 AND 100000));
