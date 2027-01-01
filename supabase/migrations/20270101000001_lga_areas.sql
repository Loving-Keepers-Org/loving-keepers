-- Areas become Nigeria's 774 local government areas, and open to families by themselves.
--
-- 1. service_areas holds one row per LGA (official list and centre points from the Office of the
--    Surveyor General of the Federation). Forms ask for the state, then the LGA, so a location is never
--    free text. An LGA is open (active) or not yet; caregivers can live in, and apply from, any of them.
-- 2. The three starting Lagos areas move to the LGAs they covered, which stay open.
-- 3. An LGA opens by itself once area_ready_caregivers (now 2) approved caregivers live there, unless an
--    admin paused it (auto_open off). Opening, by hand or by itself, emails the families waiting there.
--    When an open LGA drops below the number it stays open and the team is emailed.
-- 4. care_waitlist records the LGA a family is waiting in.

begin;

alter table public.service_areas
  add column lga_code text unique,
  add column auto_open boolean not null default true,
  add column opened_at timestamptz;
comment on column public.service_areas.lga_code is 'Official LGA code (OCHA COD-AB pcode), e.g. NGA.025.011 for Ikeja.';
comment on column public.service_areas.auto_open is 'Opens to families by itself once enough approved caregivers live here. Off when an admin pauses it.';
comment on column public.service_areas.opened_at is 'When it last opened to families.';

-- LGA names repeat across states (Surulere is in Lagos and Oyo), so names are unique per state.
alter table public.service_areas drop constraint service_areas_name_key;
alter table public.service_areas alter column city drop default;
create unique index service_areas_state_name on public.service_areas (state, name);

insert into public.service_areas (name, state, lga_code, centre_lat, centre_lng, radius_km, city, active, recruiting)
select v.name, v.state, v.code, v.lat, v.lng, v.radius, v.state, false, true
from (values
  ('Aba North', 'Abia', 'NGA.001.001', 5.1244, 7.36847, 2.9),
  ('Aba South', 'Abia', 'NGA.001.002', 5.08018, 7.35868, 4.5),
  ('Arochukwu', 'Abia', 'NGA.001.003', 5.5817, 7.72165, 15.5),
  ('Bende', 'Abia', 'NGA.001.004', 5.76228, 7.63285, 16.8),
  ('Ikwuano', 'Abia', 'NGA.001.005', 5.41195, 7.57188, 11.3),
  ('Isiala-Ngwa North', 'Abia', 'NGA.001.006', 5.29817, 7.43792, 11.4),
  ('Isiala-Ngwa South', 'Abia', 'NGA.001.007', 5.40857, 7.39208, 11.3),
  ('Isiukwuato', 'Abia', 'NGA.001.008', 5.78141, 7.47226, 13.2),
  ('Obi Ngwa', 'Abia', 'NGA.001.009', 5.14987, 7.45768, 13.6),
  ('Ohafia', 'Abia', 'NGA.001.010', 5.63199, 7.84267, 14.2),
  ('Osisioma Ngwa', 'Abia', 'NGA.001.011', 5.16064, 7.3247, 9.0),
  ('Ugwunagbo', 'Abia', 'NGA.001.012', 5.01272, 7.33717, 7.6),
  ('Ukwa East', 'Abia', 'NGA.001.013', 4.92743, 7.41852, 11.4),
  ('Ukwa West', 'Abia', 'NGA.001.014', 4.92428, 7.24505, 11.3),
  ('Umu-Nneochi', 'Abia', 'NGA.001.017', 5.96734, 7.36783, 13.0),
  ('Umuahia North', 'Abia', 'NGA.001.015', 5.55281, 7.51058, 10.2),
  ('Umuahia South', 'Abia', 'NGA.001.016', 5.49724, 7.42924, 7.9),
  ('Demsa', 'Adamawa', 'NGA.002.001', 9.49352, 12.16485, 26.8),
  ('Fufore', 'Adamawa', 'NGA.002.002', 8.94166, 12.46997, 46.7),
  ('Ganye', 'Adamawa', 'NGA.002.003', 8.42063, 11.87352, 31.1),
  ('Girei', 'Adamawa', 'NGA.002.005', 9.47063, 12.46305, 23.4),
  ('Gombi', 'Adamawa', 'NGA.002.004', 10.19513, 12.58846, 31.5),
  ('Guyuk', 'Adamawa', 'NGA.002.006', 9.86292, 11.92, 17.8),
  ('Hong', 'Adamawa', 'NGA.002.007', 10.3051, 12.95757, 34.9),
  ('Jada', 'Adamawa', 'NGA.002.008', 8.7758, 12.22267, 34.5),
  ('Lamurde', 'Adamawa', 'NGA.002.009', 9.59054, 11.75187, 22.5),
  ('Madagali', 'Adamawa', 'NGA.002.010', 10.78115, 13.52616, 20.7),
  ('Maiha', 'Adamawa', 'NGA.002.011', 9.96844, 13.1495, 24.6),
  ('Mayo-Belwa', 'Adamawa', 'NGA.002.012', 9.06957, 11.95005, 31.1),
  ('Michika', 'Adamawa', 'NGA.002.013', 10.57531, 13.44137, 19.9),
  ('Mubi North', 'Adamawa', 'NGA.002.014', 10.37223, 13.33107, 19.2),
  ('Mubi South', 'Adamawa', 'NGA.002.015', 10.1856, 13.29248, 15.2),
  ('Numan', 'Adamawa', 'NGA.002.016', 9.38706, 11.71431, 19.6),
  ('Shelleng', 'Adamawa', 'NGA.002.017', 9.93439, 12.10576, 23.5),
  ('Song', 'Adamawa', 'NGA.002.018', 9.80724, 12.55981, 43.0),
  ('Toungo', 'Adamawa', 'NGA.002.019', 7.98566, 11.88417, 50.3),
  ('Yola North', 'Adamawa', 'NGA.002.020', 9.25079, 12.44214, 5.4),
  ('Yola South', 'Adamawa', 'NGA.002.021', 9.34212, 12.286, 20.7),
  ('Abak', 'Akwa Ibom', 'NGA.003.001', 5.04102, 7.77897, 9.0),
  ('Eastern Obolo', 'Akwa Ibom', 'NGA.003.002', 4.51448, 7.65078, 7.4),
  ('Eket', 'Akwa Ibom', 'NGA.003.003', 4.63336, 7.95722, 8.7),
  ('Esit - Eket', 'Akwa Ibom', 'NGA.003.004', 4.64404, 8.06872, 8.8),
  ('Essien Udim', 'Akwa Ibom', 'NGA.003.005', 5.11034, 7.62604, 11.5),
  ('Etim Ekpo', 'Akwa Ibom', 'NGA.003.006', 4.99616, 7.65448, 10.1),
  ('Etinan', 'Akwa Ibom', 'NGA.003.007', 4.77951, 7.84345, 8.9),
  ('Ibeno', 'Akwa Ibom', 'NGA.003.008', 4.57419, 8.16604, 10.5),
  ('Ibesikpo Asutan', 'Akwa Ibom', 'NGA.003.009', 4.93631, 7.95802, 9.0),
  ('Ibiono Ibom', 'Akwa Ibom', 'NGA.003.010', 5.19218, 7.89713, 12.4),
  ('Ika', 'Akwa Ibom', 'NGA.003.011', 4.98166, 7.51482, 7.3),
  ('Ikono', 'Akwa Ibom', 'NGA.003.012', 5.23108, 7.79523, 11.0),
  ('Ikot Abasi', 'Akwa Ibom', 'NGA.003.013', 4.6024, 7.61447, 12.2),
  ('Ikot Ekpene', 'Akwa Ibom', 'NGA.003.014', 5.19308, 7.70075, 7.3),
  ('Ini', 'Akwa Ibom', 'NGA.003.015', 5.3895, 7.75054, 13.2),
  ('Itu', 'Akwa Ibom', 'NGA.003.016', 5.17764, 8.02544, 9.1),
  ('Mbo', 'Akwa Ibom', 'NGA.003.017', 4.64673, 8.27859, 11.6),
  ('Mkpat Enin', 'Akwa Ibom', 'NGA.003.018', 4.72495, 7.75941, 12.7),
  ('Nsit Atai', 'Akwa Ibom', 'NGA.003.019', 4.81221, 8.01615, 7.7),
  ('Nsit Ibom', 'Akwa Ibom', 'NGA.003.020', 4.86002, 7.90129, 7.7),
  ('Nsit Ubium', 'Akwa Ibom', 'NGA.003.021', 4.74136, 7.94724, 9.6),
  ('Obot Akara', 'Akwa Ibom', 'NGA.003.022', 5.2365, 7.60048, 10.4),
  ('Okobo', 'Akwa Ibom', 'NGA.003.023', 4.8254, 8.1329, 11.7),
  ('Onna', 'Akwa Ibom', 'NGA.003.024', 4.59786, 7.84633, 8.7),
  ('Oron', 'Akwa Ibom', 'NGA.003.025', 4.80823, 8.23205, 5.1),
  ('Oruk Anam', 'Akwa Ibom', 'NGA.003.026', 4.75089, 7.61849, 15.8),
  ('Udung Uko', 'Akwa Ibom', 'NGA.003.027', 4.7491, 8.2771, 5.5),
  ('Ukanafun', 'Akwa Ibom', 'NGA.003.028', 4.89014, 7.60065, 10.0),
  ('Uruan', 'Akwa Ibom', 'NGA.003.029', 4.95145, 8.07484, 12.6),
  ('Urue-Offong/Oruko', 'Akwa Ibom', 'NGA.003.030', 4.70898, 8.15263, 7.3),
  ('Uyo', 'Akwa Ibom', 'NGA.003.031', 5.03292, 7.94884, 9.2),
  ('Aguata', 'Anambra', 'NGA.004.001', 5.9868, 7.09025, 8.9),
  ('Anambra East', 'Anambra', 'NGA.004.002', 6.34382, 6.91345, 10.9),
  ('Anambra West', 'Anambra', 'NGA.004.003', 6.46734, 6.7786, 20.9),
  ('Anaocha', 'Anambra', 'NGA.004.004', 6.10291, 7.02792, 6.8),
  ('Awka North', 'Anambra', 'NGA.004.005', 6.34874, 7.0547, 12.6),
  ('Awka South', 'Anambra', 'NGA.004.006', 6.19863, 7.09335, 8.9),
  ('Ayamelum', 'Anambra', 'NGA.004.007', 6.61472, 7.01714, 16.4),
  ('Dunukofia', 'Anambra', 'NGA.004.008', 6.26948, 6.98123, 4.9),
  ('Ekwusigo', 'Anambra', 'NGA.004.009', 6.00423, 6.83865, 7.5),
  ('Idemili North', 'Anambra', 'NGA.004.010', 6.13199, 6.8593, 7.8),
  ('Idemili South', 'Anambra', 'NGA.004.011', 6.07278, 6.82883, 7.8),
  ('Ihiala', 'Anambra', 'NGA.004.012', 5.85613, 6.84379, 10.5),
  ('Njikoka', 'Anambra', 'NGA.004.013', 6.16241, 6.98743, 6.7),
  ('Nnewi North', 'Anambra', 'NGA.004.014', 6.00577, 6.91336, 5.6),
  ('Nnewi South', 'Anambra', 'NGA.004.015', 5.95001, 6.98982, 8.4),
  ('Ogbaru', 'Anambra', 'NGA.004.016', 5.80573, 6.72057, 15.4),
  ('Onitsha North', 'Anambra', 'NGA.004.017', 6.16911, 6.80406, 4.2),
  ('Onitsha South', 'Anambra', 'NGA.004.018', 6.13867, 6.77176, 2.1),
  ('Orumba North', 'Anambra', 'NGA.004.019', 6.10214, 7.16496, 12.1),
  ('Orumba South', 'Anambra', 'NGA.004.020', 5.97721, 7.20926, 9.3),
  ('Oyi', 'Anambra', 'NGA.004.021', 6.21407, 6.89457, 7.9),
  ('Alkaleri', 'Bauchi', 'NGA.005.001', 9.87391, 10.48644, 52.5),
  ('Bauchi', 'Bauchi', 'NGA.005.002', 10.18793, 9.8588, 40.9),
  ('Bogoro', 'Bauchi', 'NGA.005.003', 9.62556, 9.58257, 20.2),
  ('Damban', 'Bauchi', 'NGA.005.004', 11.62625, 10.79142, 22.4),
  ('Darazo', 'Bauchi', 'NGA.005.005', 11.03926, 10.46103, 37.4),
  ('Dass', 'Bauchi', 'NGA.005.006', 10.00842, 9.4786, 17.8),
  ('Gamawa', 'Bauchi', 'NGA.005.007', 12.07255, 10.60409, 36.7),
  ('Ganjuwa', 'Bauchi', 'NGA.005.008', 10.70454, 10.00221, 47.3),
  ('Giade', 'Bauchi', 'NGA.005.009', 11.34768, 10.21696, 18.5),
  ('Itas/Gadau', 'Bauchi', 'NGA.005.010', 11.9011, 10.1137, 27.5),
  ('Jama''are', 'Bauchi', 'NGA.005.011', 11.67405, 9.88047, 13.2),
  ('Katagum', 'Bauchi', 'NGA.005.012', 11.6045, 10.46497, 24.7),
  ('Kirfi', 'Bauchi', 'NGA.005.013', 10.44786, 10.42747, 32.2),
  ('Misau', 'Bauchi', 'NGA.005.014', 11.36772, 10.4722, 21.4),
  ('Ningi', 'Bauchi', 'NGA.005.015', 11.08194, 9.27384, 46.2),
  ('Shira', 'Bauchi', 'NGA.005.016', 11.49838, 10.02575, 25.1),
  ('Tafawa-Balewa', 'Bauchi', 'NGA.005.017', 9.82544, 9.75769, 33.5),
  ('Toro', 'Bauchi', 'NGA.005.018', 10.43733, 9.2645, 56.1),
  ('Warji', 'Bauchi', 'NGA.005.019', 11.15283, 9.75149, 17.4),
  ('Zaki', 'Bauchi', 'NGA.005.020', 12.02495, 10.30281, 29.5),
  ('Brass', 'Bayelsa', 'NGA.006.001', 4.38159, 6.09255, 20.7),
  ('Ekeremor', 'Bayelsa', 'NGA.006.002', 4.89444, 5.60131, 28.9),
  ('Kolokuma/Opokuma', 'Bayelsa', 'NGA.006.003', 5.12931, 6.2902, 12.7),
  ('Nembe', 'Bayelsa', 'NGA.006.004', 4.49927, 6.32732, 25.4),
  ('Ogbia', 'Bayelsa', 'NGA.006.005', 4.75796, 6.32269, 17.6),
  ('Sagbama', 'Bayelsa', 'NGA.006.006', 5.25084, 6.35496, 20.9),
  ('Southern Ijaw', 'Bayelsa', 'NGA.006.007', 4.62374, 5.88753, 35.5),
  ('Yenegoa', 'Bayelsa', 'NGA.006.008', 4.99581, 6.33067, 17.7),
  ('Ado', 'Benue', 'NGA.007.001', 6.83132, 8.02704, 23.3),
  ('Agatu', 'Benue', 'NGA.007.002', 7.89183, 7.78916, 21.9),
  ('Apa', 'Benue', 'NGA.007.003', 7.65723, 7.88089, 20.6),
  ('Buruku', 'Benue', 'NGA.007.004', 7.17605, 9.17269, 23.2),
  ('Gboko', 'Benue', 'NGA.007.005', 7.35788, 8.76468, 29.5),
  ('Guma', 'Benue', 'NGA.007.006', 7.8881, 8.86094, 36.2),
  ('Gwer East', 'Benue', 'NGA.007.007', 7.3141, 8.34965, 30.2),
  ('Gwer West', 'Benue', 'NGA.007.008', 7.63495, 8.2341, 25.6),
  ('Katsina-Ala', 'Benue', 'NGA.007.009', 7.26326, 9.50938, 35.1),
  ('Konshisha', 'Benue', 'NGA.007.010', 7.04693, 8.63253, 27.8),
  ('Kwande', 'Benue', 'NGA.007.011', 6.76891, 9.47652, 32.8),
  ('Logo', 'Benue', 'NGA.007.012', 7.66106, 9.27795, 27.3),
  ('Makurdi', 'Benue', 'NGA.007.013', 7.73857, 8.53681, 19.3),
  ('Obi', 'Benue', 'NGA.007.014', 7.02212, 8.30046, 15.1),
  ('Ogbadibo', 'Benue', 'NGA.007.015', 7.00254, 7.65028, 16.6),
  ('Ohimini', 'Benue', 'NGA.007.016', 7.25686, 7.94975, 16.6),
  ('Oju', 'Benue', 'NGA.007.017', 6.87214, 8.44884, 23.4),
  ('Okpokwu', 'Benue', 'NGA.007.018', 7.06256, 7.87588, 20.6),
  ('Oturkpo', 'Benue', 'NGA.007.019', 7.44717, 7.99736, 25.0),
  ('Tarka', 'Benue', 'NGA.007.020', 7.61827, 8.85801, 14.8),
  ('Ukum', 'Benue', 'NGA.007.021', 7.64598, 9.64645, 28.6),
  ('Ushongo', 'Benue', 'NGA.007.022', 7.14532, 8.95667, 25.2),
  ('Vandeikya', 'Benue', 'NGA.007.023', 6.86879, 9.07956, 21.2),
  ('Abadam', 'Borno', 'NGA.008.001', 13.50978, 13.45323, 42.6),
  ('Askira/Uba', 'Borno', 'NGA.008.002', 10.70601, 13.14448, 33.8),
  ('Bama', 'Borno', 'NGA.008.003', 11.51578, 14.16639, 48.1),
  ('Bayo', 'Borno', 'NGA.008.004', 10.31781, 11.70408, 20.8),
  ('Biu', 'Borno', 'NGA.008.005', 10.84506, 12.11976, 38.8),
  ('Chibok', 'Borno', 'NGA.008.006', 10.85458, 12.72594, 26.4),
  ('Damboa', 'Borno', 'NGA.008.007', 11.1465, 13.1265, 51.7),
  ('Dikwa', 'Borno', 'NGA.008.008', 11.90969, 14.00213, 29.4),
  ('Gubio', 'Borno', 'NGA.008.009', 12.62059, 12.74808, 34.7),
  ('Guzamala', 'Borno', 'NGA.008.010', 12.77307, 13.35088, 34.0),
  ('Gwoza', 'Borno', 'NGA.008.011', 11.17342, 13.57442, 36.7),
  ('Hawul', 'Borno', 'NGA.008.012', 10.45932, 12.35368, 30.4),
  ('Jere', 'Borno', 'NGA.008.013', 12.00609, 13.15745, 19.7),
  ('Kaga', 'Borno', 'NGA.008.014', 11.7239, 12.46382, 34.4),
  ('Kala/Balge', 'Borno', 'NGA.008.015', 11.96696, 14.47615, 29.4),
  ('Konduga', 'Borno', 'NGA.008.016', 11.54054, 12.87259, 52.3),
  ('Kukawa', 'Borno', 'NGA.008.017', 13.05536, 13.71814, 47.5),
  ('Kwaya Kusar', 'Borno', 'NGA.008.018', 10.45113, 11.89975, 18.5),
  ('Mafa', 'Borno', 'NGA.008.019', 11.98112, 13.48776, 36.2),
  ('Magumeri', 'Borno', 'NGA.008.020', 12.20445, 12.54909, 46.6),
  ('Maiduguri', 'Borno', 'NGA.008.021', 11.83253, 13.13367, 8.0),
  ('Marte', 'Borno', 'NGA.008.022', 12.50189, 13.91253, 37.0),
  ('Mobbar', 'Borno', 'NGA.008.023', 13.11883, 12.70376, 35.5),
  ('Monguno', 'Borno', 'NGA.008.024', 12.52628, 13.61209, 29.5),
  ('Ngala', 'Borno', 'NGA.008.025', 12.22021, 14.16786, 26.0),
  ('Nganzai', 'Borno', 'NGA.008.026', 12.48763, 13.1217, 32.6),
  ('Shani', 'Borno', 'NGA.008.027', 10.1699, 11.95033, 23.7),
  ('Abi', 'Cross River', 'NGA.009.001', 5.85769, 8.0279, 11.1),
  ('Akamkpa', 'Cross River', 'NGA.009.002', 5.39571, 8.54231, 48.3),
  ('Akpabuyo', 'Cross River', 'NGA.009.003', 4.88788, 8.49146, 19.2),
  ('Bakassi', 'Cross River', 'NGA.009.004', 4.80815, 8.57924, 2.0),
  ('Bekwara', 'Cross River', 'NGA.009.005', 6.68495, 8.89852, 12.0),
  ('Biase', 'Cross River', 'NGA.009.006', 5.63251, 8.02859, 24.3),
  ('Boki', 'Cross River', 'NGA.009.007', 6.23478, 8.98578, 36.1),
  ('Calabar South', 'Cross River', 'NGA.009.008', 4.88979, 8.30455, 9.2),
  ('Calabar-Municipal', 'Cross River', 'NGA.009.009', 4.9936, 8.3488, 7.9),
  ('Etung', 'Cross River', 'NGA.009.010', 5.79186, 8.75863, 19.7),
  ('Ikom', 'Cross River', 'NGA.009.011', 6.18597, 8.59641, 30.0),
  ('Obanliku', 'Cross River', 'NGA.009.012', 6.4817, 9.37328, 20.6),
  ('Obubra', 'Cross River', 'NGA.009.013', 5.92805, 8.3614, 22.9),
  ('Obudu', 'Cross River', 'NGA.009.014', 6.55876, 9.07705, 14.6),
  ('Odukpani', 'Cross River', 'NGA.009.015', 5.09872, 8.21909, 24.9),
  ('Ogoja', 'Cross River', 'NGA.009.016', 6.4479, 8.64171, 20.5),
  ('Yakurr', 'Cross River', 'NGA.009.017', 5.77378, 8.19788, 17.4),
  ('Yala', 'Cross River', 'NGA.009.018', 6.62058, 8.50006, 28.6),
  ('Aniocha North', 'Delta', 'NGA.010.001', 6.37495, 6.49984, 13.6),
  ('Aniocha South', 'Delta', 'NGA.010.002', 6.15716, 6.49554, 20.0),
  ('Bomadi', 'Delta', 'NGA.010.003', 5.15517, 5.90252, 7.7),
  ('Burutu', 'Delta', 'NGA.010.004', 5.22612, 5.58595, 29.5),
  ('Ethiope East', 'Delta', 'NGA.010.005', 5.66731, 5.97536, 13.2),
  ('Ethiope West', 'Delta', 'NGA.010.006', 5.85587, 5.84157, 15.7),
  ('Ika North East', 'Delta', 'NGA.010.007', 6.16929, 6.27845, 14.6),
  ('Ika South', 'Delta', 'NGA.010.008', 6.28484, 6.14171, 14.1),
  ('Isoko North', 'Delta', 'NGA.010.009', 5.5697, 6.23921, 14.9),
  ('Isoko South', 'Delta', 'NGA.010.010', 5.35264, 6.20129, 17.8),
  ('Ndokwa East', 'Delta', 'NGA.010.011', 5.79153, 6.55333, 27.2),
  ('Ndokwa West', 'Delta', 'NGA.010.012', 5.69765, 6.25776, 19.4),
  ('Okpe', 'Delta', 'NGA.010.013', 5.69955, 5.77915, 14.8),
  ('Oshimili North', 'Delta', 'NGA.010.014', 6.33619, 6.6426, 15.3),
  ('Oshimili South', 'Delta', 'NGA.010.015', 6.05091, 6.67016, 11.1),
  ('Patani', 'Delta', 'NGA.010.016', 5.15045, 6.02851, 10.2),
  ('Sapele', 'Delta', 'NGA.010.017', 5.8496, 5.63698, 14.0),
  ('Udu', 'Delta', 'NGA.010.018', 5.46395, 5.82666, 8.7),
  ('Ughelli North', 'Delta', 'NGA.010.019', 5.6791, 6.11355, 19.5),
  ('Ughelli South', 'Delta', 'NGA.010.020', 5.26714, 5.92911, 18.8),
  ('Ukwuani', 'Delta', 'NGA.010.021', 5.85631, 6.26959, 13.7),
  ('Uvwie', 'Delta', 'NGA.010.022', 5.58599, 5.77892, 7.2),
  ('Warri North', 'Delta', 'NGA.010.023', 5.89406, 5.13653, 29.2),
  ('Warri South', 'Delta', 'NGA.010.024', 5.65254, 5.58949, 16.2),
  ('Warri South West', 'Delta', 'NGA.010.025', 5.50373, 5.41636, 27.4),
  ('Abakaliki', 'Ebonyi', 'NGA.011.001', 6.25613, 8.14636, 14.6),
  ('Afikpo North', 'Ebonyi', 'NGA.011.002', 5.90491, 7.92141, 10.5),
  ('Afikpo South', 'Ebonyi', 'NGA.011.003', 5.86957, 7.80151, 13.1),
  ('Ebonyi', 'Ebonyi', 'NGA.011.004', 6.39064, 8.0946, 15.2),
  ('Ezza North', 'Ebonyi', 'NGA.011.005', 6.26683, 7.97832, 13.8),
  ('Ezza South', 'Ebonyi', 'NGA.011.006', 6.11953, 8.00923, 11.0),
  ('Ikwo', 'Ebonyi', 'NGA.011.007', 6.10092, 8.21139, 17.3),
  ('Ishielu', 'Ebonyi', 'NGA.011.008', 6.39165, 7.82226, 17.8),
  ('Ivo', 'Ebonyi', 'NGA.011.009', 5.89489, 7.59745, 11.1),
  ('Izzi', 'Ebonyi', 'NGA.011.010', 6.45019, 8.28047, 22.3),
  ('Ohaozara', 'Ebonyi', 'NGA.011.011', 6.01178, 7.75969, 12.4),
  ('Ohaukwu', 'Ebonyi', 'NGA.011.012', 6.47363, 7.98871, 16.6),
  ('Onicha', 'Ebonyi', 'NGA.011.013', 6.13611, 7.81521, 14.2),
  ('Akoko-Edo', 'Edo', 'NGA.012.001', 7.31961, 6.1562, 24.8),
  ('Egor', 'Edo', 'NGA.012.002', 6.37472, 5.58924, 5.9),
  ('Esan Central', 'Edo', 'NGA.012.003', 6.70113, 6.20646, 11.0),
  ('Esan North East', 'Edo', 'NGA.012.004', 6.70536, 6.301, 12.5),
  ('Esan South East', 'Edo', 'NGA.012.005', 6.61718, 6.51308, 24.5),
  ('Esan West', 'Edo', 'NGA.012.006', 6.7462, 6.11742, 15.4),
  ('Etsako Central', 'Edo', 'NGA.012.007', 6.92016, 6.58217, 17.4),
  ('Etsako East', 'Edo', 'NGA.012.008', 7.16766, 6.60661, 22.8),
  ('Etsako West', 'Edo', 'NGA.012.009', 7.09712, 6.29343, 20.7),
  ('Igueben', 'Edo', 'NGA.012.010', 6.46078, 6.24283, 12.7),
  ('Ikpoba-Okha', 'Edo', 'NGA.012.011', 6.13533, 5.63692, 19.8),
  ('Oredo', 'Edo', 'NGA.012.012', 6.26289, 5.58727, 10.7),
  ('Orhionmwon', 'Edo', 'NGA.012.013', 6.07554, 5.96355, 33.2),
  ('Ovia North East', 'Edo', 'NGA.012.014', 6.58574, 5.60249, 32.7),
  ('Ovia South West', 'Edo', 'NGA.012.015', 6.38722, 5.27291, 35.6),
  ('Owan East', 'Edo', 'NGA.012.016', 6.97341, 6.09778, 23.7),
  ('Owan West', 'Edo', 'NGA.012.017', 6.89136, 5.89012, 18.4),
  ('Uhunmwonde', 'Edo', 'NGA.012.018', 6.50265, 5.92091, 30.2),
  ('Ado Ekiti', 'Ekiti', 'NGA.013.001', 7.61642, 5.26423, 12.9),
  ('Aiyekire (Gbonyin)', 'Ekiti', 'NGA.013.002', 7.59778, 5.5454, 14.1),
  ('Efon', 'Ekiti', 'NGA.013.003', 7.66009, 4.93046, 10.3),
  ('Ekiti East', 'Ekiti', 'NGA.013.004', 7.76522, 5.69708, 12.0),
  ('Ekiti South West', 'Ekiti', 'NGA.013.005', 7.48822, 4.9963, 12.4),
  ('Ekiti West', 'Ekiti', 'NGA.013.006', 7.682, 5.04514, 13.1),
  ('Emure', 'Ekiti', 'NGA.013.007', 7.42603, 5.50725, 10.7),
  ('Ido-Osi', 'Ekiti', 'NGA.013.008', 7.85209, 5.19726, 10.3),
  ('Ijero', 'Ekiti', 'NGA.013.009', 7.84195, 5.05827, 13.1),
  ('Ikere', 'Ekiti', 'NGA.013.010', 7.49285, 5.2088, 10.4),
  ('Ikole', 'Ekiti', 'NGA.013.011', 7.81667, 5.51909, 22.1),
  ('Ilejemeji', 'Ekiti', 'NGA.013.012', 7.94204, 5.22857, 6.6),
  ('Irepodun/Ifelodun', 'Ekiti', 'NGA.013.013', 7.72121, 5.18296, 12.2),
  ('Ise/Orun', 'Ekiti', 'NGA.013.014', 7.47045, 5.37888, 13.8),
  ('Moba', 'Ekiti', 'NGA.013.015', 8.00102, 5.14304, 9.5),
  ('Oye', 'Ekiti', 'NGA.013.016', 7.90168, 5.33969, 15.2),
  ('Aninri', 'Enugu', 'NGA.014.001', 6.04032, 7.59983, 13.0),
  ('Awgu', 'Enugu', 'NGA.014.002', 6.19443, 7.44796, 14.2),
  ('Enugu East', 'Enugu', 'NGA.014.003', 6.54945, 7.56678, 13.4),
  ('Enugu North', 'Enugu', 'NGA.014.004', 6.44497, 7.47442, 6.5),
  ('Enugu South', 'Enugu', 'NGA.014.005', 6.39286, 7.51685, 5.9),
  ('Ezeagu', 'Enugu', 'NGA.014.006', 6.39195, 7.23759, 17.1),
  ('Igbo-Etiti', 'Enugu', 'NGA.014.007', 6.67681, 7.44291, 12.4),
  ('Igbo-Eze North', 'Enugu', 'NGA.014.008', 7.00924, 7.46591, 11.8),
  ('Igbo-Eze South', 'Enugu', 'NGA.014.009', 6.94917, 7.35627, 8.8),
  ('Isi-Uzo', 'Enugu', 'NGA.014.010', 6.74017, 7.73706, 19.7),
  ('Nkanu East', 'Enugu', 'NGA.014.011', 6.22898, 7.64764, 18.7),
  ('Nkanu West', 'Enugu', 'NGA.014.012', 6.30342, 7.53174, 10.8),
  ('Nsukka', 'Enugu', 'NGA.014.013', 6.82367, 7.36904, 16.0),
  ('Oji-River', 'Enugu', 'NGA.014.014', 6.12647, 7.32052, 13.7),
  ('Udenu', 'Enugu', 'NGA.014.015', 6.88681, 7.54236, 10.9),
  ('Udi', 'Enugu', 'NGA.014.016', 6.53433, 7.37234, 20.2),
  ('Uzo-Uwani', 'Enugu', 'NGA.014.017', 6.7727, 7.19049, 19.6),
  ('Abaji', 'FCT Abuja', 'NGA.015.001', 8.51619, 6.84109, 19.5),
  ('Abuja Municipal', 'FCT Abuja', 'NGA.015.002', 8.97221, 7.43488, 28.1),
  ('Bwari', 'FCT Abuja', 'NGA.015.003', 9.25066, 7.46145, 21.9),
  ('Gwagwalada', 'FCT Abuja', 'NGA.015.004', 9.06896, 7.02616, 21.4),
  ('Kuje', 'FCT Abuja', 'NGA.015.005', 8.63336, 7.25297, 26.5),
  ('Kwali', 'FCT Abuja', 'NGA.015.006', 8.73424, 6.96708, 24.0),
  ('Akko', 'Gombe', 'NGA.016.001', 10.12515, 11.01285, 33.5),
  ('Balanga', 'Gombe', 'NGA.016.002', 9.93887, 11.70602, 27.1),
  ('Billiri', 'Gombe', 'NGA.016.003', 9.8309, 11.14019, 18.7),
  ('Dukku', 'Gombe', 'NGA.016.004', 10.85198, 10.86863, 41.1),
  ('Funakaye', 'Gombe', 'NGA.016.005', 10.6876, 11.27916, 27.0),
  ('Gombe', 'Gombe', 'NGA.016.006', 10.29077, 11.1599, 4.6),
  ('Kaltungo', 'Gombe', 'NGA.016.007', 9.83283, 11.42325, 23.0),
  ('Kwami', 'Gombe', 'NGA.016.008', 10.47336, 11.10448, 28.1),
  ('Nafada', 'Gombe', 'NGA.016.009', 11.09621, 11.23589, 26.9),
  ('Shomgom', 'Gombe', 'NGA.016.010', 9.6616, 11.21894, 19.9),
  ('Yamaltu/Deba', 'Gombe', 'NGA.016.011', 10.20744, 11.44145, 30.0),
  ('Aboh-Mbaise', 'Imo', 'NGA.017.001', 5.38316, 7.2775, 9.0),
  ('Ahiazu-Mbaise', 'Imo', 'NGA.017.002', 5.55611, 7.26498, 7.2),
  ('Ehime-Mbano', 'Imo', 'NGA.017.003', 5.66888, 7.29573, 8.9),
  ('Ezinihitte', 'Imo', 'NGA.017.004', 5.46647, 7.31317, 7.4),
  ('Ideato North', 'Imo', 'NGA.017.005', 5.88943, 7.0853, 9.1),
  ('Ideato South', 'Imo', 'NGA.017.006', 5.81836, 7.1312, 6.9),
  ('Ihitte/Uboma', 'Imo', 'NGA.017.007', 5.62927, 7.38393, 7.0),
  ('Ikeduru', 'Imo', 'NGA.017.008', 5.5622, 7.15268, 9.1),
  ('Isiala Mbano', 'Imo', 'NGA.017.009', 5.6992, 7.20251, 8.4),
  ('Isu', 'Imo', 'NGA.017.010', 5.70099, 7.04963, 4.9),
  ('Mbaitoli', 'Imo', 'NGA.017.011', 5.59064, 7.03099, 9.6),
  ('Ngor-Okpala', 'Imo', 'NGA.017.012', 5.32173, 7.16471, 15.8),
  ('Njaba', 'Imo', 'NGA.017.013', 5.73664, 6.99422, 6.0),
  ('Nkwerre', 'Imo', 'NGA.017.014', 5.75469, 7.12064, 4.0),
  ('Nwangele', 'Imo', 'NGA.017.015', 5.70768, 7.12972, 5.6),
  ('Obowo', 'Imo', 'NGA.017.016', 5.57248, 7.3391, 6.3),
  ('Oguta', 'Imo', 'NGA.017.017', 5.68102, 6.78411, 13.9),
  ('Ohaji/Egbema', 'Imo', 'NGA.017.018', 5.34984, 6.85443, 20.3),
  ('Okigwe', 'Imo', 'NGA.017.019', 5.83944, 7.32025, 11.9),
  ('Orlu', 'Imo', 'NGA.017.020', 5.79553, 7.03177, 7.5),
  ('Orsu', 'Imo', 'NGA.017.021', 5.8451, 6.97768, 5.9),
  ('Oru East', 'Imo', 'NGA.017.022', 5.67557, 6.94791, 7.8),
  ('Oru West', 'Imo', 'NGA.017.023', 5.7186, 6.87176, 6.7),
  ('Owerri North', 'Imo', 'NGA.017.024', 5.45366, 7.10727, 9.4),
  ('Owerri West', 'Imo', 'NGA.017.025', 5.50133, 6.93769, 11.5),
  ('Owerri-Municipal', 'Imo', 'NGA.017.026', 5.47851, 7.02196, 5.1),
  ('Unuimo', 'Imo', 'NGA.017.027', 5.78857, 7.22364, 7.0),
  ('Auyo', 'Jigawa', 'NGA.018.001', 12.31748, 9.91606, 13.9),
  ('Babura', 'Jigawa', 'NGA.018.002', 12.57653, 8.82096, 21.4),
  ('Biriniwa', 'Jigawa', 'NGA.018.003', 12.84285, 10.1058, 27.0),
  ('Birni Kudu', 'Jigawa', 'NGA.018.004', 11.4741, 9.50976, 25.4),
  ('Buji', 'Jigawa', 'NGA.018.005', 11.60597, 9.73699, 16.1),
  ('Dutse', 'Jigawa', 'NGA.018.006', 11.87528, 9.32003, 21.7),
  ('Gagarawa', 'Jigawa', 'NGA.018.007', 12.48964, 9.52539, 16.3),
  ('Garki', 'Jigawa', 'NGA.018.008', 12.44367, 8.99859, 25.4),
  ('Gumel', 'Jigawa', 'NGA.018.009', 12.64277, 9.39664, 10.2),
  ('Guri', 'Jigawa', 'NGA.018.010', 12.59043, 10.47351, 22.1),
  ('Gwaram', 'Jigawa', 'NGA.018.011', 11.11273, 10.02087, 29.2),
  ('Gwiwa', 'Jigawa', 'NGA.018.012', 12.75389, 8.31133, 14.4),
  ('Hadejia', 'Jigawa', 'NGA.018.013', 12.46597, 10.04912, 3.8),
  ('Jahun', 'Jigawa', 'NGA.018.014', 12.08105, 9.48516, 23.9),
  ('Kafin Hausa', 'Jigawa', 'NGA.018.015', 12.13234, 9.99088, 25.1),
  ('Kaugama', 'Jigawa', 'NGA.018.016', 12.40012, 9.68885, 19.4),
  ('Kazaure', 'Jigawa', 'NGA.018.017', 12.6474, 8.4764, 13.2),
  ('Kiri Kasamma', 'Jigawa', 'NGA.018.018', 12.52871, 10.24173, 19.5),
  ('Kiyawa', 'Jigawa', 'NGA.018.019', 11.80361, 9.5142, 21.7),
  ('Maigatari', 'Jigawa', 'NGA.018.020', 12.69375, 9.63293, 21.0),
  ('Malam Madori', 'Jigawa', 'NGA.018.021', 12.52972, 9.93803, 19.2),
  ('Miga', 'Jigawa', 'NGA.018.022', 12.24275, 9.65095, 16.2),
  ('Ringim', 'Jigawa', 'NGA.018.023', 12.19042, 9.06869, 21.6),
  ('Roni', 'Jigawa', 'NGA.018.024', 12.54442, 8.36977, 11.8),
  ('Sule-Tankarkar', 'Jigawa', 'NGA.018.025', 12.65532, 9.18359, 23.8),
  ('Taura', 'Jigawa', 'NGA.018.026', 12.27961, 9.48383, 17.3),
  ('Yankwashi', 'Jigawa', 'NGA.018.027', 12.78181, 8.5377, 12.4),
  ('Birnin-Gwari', 'Kaduna', 'NGA.019.001', 11.02868, 6.92105, 54.7),
  ('Chikun', 'Kaduna', 'NGA.019.002', 10.28471, 7.26394, 45.3),
  ('Giwa', 'Kaduna', 'NGA.019.003', 11.16341, 7.43834, 30.2),
  ('Igabi', 'Kaduna', 'NGA.019.004', 10.77783, 7.5666, 39.4),
  ('Ikara', 'Kaduna', 'NGA.019.005', 11.2143, 8.21203, 20.8),
  ('Jaba', 'Kaduna', 'NGA.019.006', 9.49501, 8.02409, 14.4),
  ('Jema''a', 'Kaduna', 'NGA.019.007', 9.37518, 8.18616, 25.5),
  ('Kachia', 'Kaduna', 'NGA.019.008', 9.82911, 7.54536, 45.9),
  ('Kaduna North', 'Kaduna', 'NGA.019.009', 10.53175, 7.44706, 5.2),
  ('Kaduna South', 'Kaduna', 'NGA.019.010', 10.50781, 7.40367, 4.9),
  ('Kagarko', 'Kaduna', 'NGA.019.011', 9.49077, 7.78823, 29.6),
  ('Kajuru', 'Kaduna', 'NGA.019.012', 10.27247, 7.83834, 33.9),
  ('Kaura', 'Kaduna', 'NGA.019.013', 9.5985, 8.43325, 15.4),
  ('Kauru', 'Kaduna', 'NGA.019.014', 10.44847, 8.22007, 37.1),
  ('Kubau', 'Kaduna', 'NGA.019.015', 10.85325, 8.41153, 32.9),
  ('Kudan', 'Kaduna', 'NGA.019.016', 11.26641, 7.75928, 12.4),
  ('Lere', 'Kaduna', 'NGA.019.017', 10.37293, 8.56521, 32.5),
  ('Markafi', 'Kaduna', 'NGA.019.018', 11.31074, 7.95704, 16.2),
  ('Sabon-Gari', 'Kaduna', 'NGA.019.019', 11.16159, 7.70997, 11.0),
  ('Sanga', 'Kaduna', 'NGA.019.020', 9.22328, 8.50899, 26.2),
  ('Soba', 'Kaduna', 'NGA.019.021', 10.96404, 8.00992, 32.1),
  ('Zango-Kataf', 'Kaduna', 'NGA.019.022', 9.8491, 8.24852, 32.7),
  ('Zaria', 'Kaduna', 'NGA.019.023', 11.04686, 7.68607, 13.4),
  ('Ajingi', 'Kano', 'NGA.020.001', 11.97231, 9.02372, 18.1),
  ('Albasu', 'Kano', 'NGA.020.002', 11.62546, 9.02795, 14.3),
  ('Bagwai', 'Kano', 'NGA.020.003', 12.11691, 8.14199, 13.9),
  ('Bebeji', 'Kano', 'NGA.020.004', 11.44914, 8.30989, 18.2),
  ('Bichi', 'Kano', 'NGA.020.005', 12.25425, 8.24823, 17.8),
  ('Bunkure', 'Kano', 'NGA.020.006', 11.68464, 8.56156, 14.2),
  ('Dala', 'Kano', 'NGA.020.007', 12.01908, 8.50265, 2.5),
  ('Dambatta', 'Kano', 'NGA.020.008', 12.40561, 8.62669, 19.0),
  ('Dawakin Kudu', 'Kano', 'NGA.020.009', 11.83036, 8.64159, 13.3),
  ('Dawakin Tofa', 'Kano', 'NGA.020.010', 12.15661, 8.42065, 14.2),
  ('Doguwa', 'Kano', 'NGA.020.011', 10.73806, 8.69466, 26.1),
  ('Fagge', 'Kano', 'NGA.020.012', 12.03778, 8.52268, 4.2),
  ('Gabasawa', 'Kano', 'NGA.020.013', 12.15959, 8.86662, 16.7),
  ('Garko', 'Kano', 'NGA.020.014', 11.56109, 8.82979, 14.2),
  ('Garum Mallam', 'Kano', 'NGA.020.015', 11.67568, 8.3885, 10.2),
  ('Gaya', 'Kano', 'NGA.020.016', 11.78549, 9.04771, 16.1),
  ('Gezawa', 'Kano', 'NGA.020.017', 12.06131, 8.72799, 12.5),
  ('Gwale', 'Kano', 'NGA.020.018', 11.9878, 8.48403, 3.3),
  ('Gwarzo', 'Kano', 'NGA.020.019', 11.8946, 7.96998, 14.1),
  ('Kabo', 'Kano', 'NGA.020.020', 11.86228, 8.1942, 13.1),
  ('Kano Municipal', 'Kano', 'NGA.020.021', 11.97006, 8.5152, 2.8),
  ('Karaye', 'Kano', 'NGA.020.022', 11.75105, 7.99167, 14.4),
  ('Kibiya', 'Kano', 'NGA.020.023', 11.50004, 8.68911, 14.1),
  ('Kiru', 'Kano', 'NGA.020.024', 11.60876, 8.13067, 20.4),
  ('Kumbotso', 'Kano', 'NGA.020.025', 11.92242, 8.45009, 9.4),
  ('Kunchi', 'Kano', 'NGA.020.026', 12.44912, 8.25823, 15.5),
  ('Kura', 'Kano', 'NGA.020.027', 11.78757, 8.47565, 9.5),
  ('Madobi', 'Kano', 'NGA.020.028', 11.78719, 8.3545, 10.9),
  ('Makoda', 'Kano', 'NGA.020.029', 12.31672, 8.51653, 13.6),
  ('Minjibir', 'Kano', 'NGA.020.030', 12.17116, 8.62818, 14.1),
  ('Nasarawa', 'Kano', 'NGA.020.031', 11.99772, 8.5883, 4.4),
  ('Rano', 'Kano', 'NGA.020.032', 11.45274, 8.50726, 15.4),
  ('Rimin Gado', 'Kano', 'NGA.020.033', 11.90427, 8.32756, 11.1),
  ('Rogo', 'Kano', 'NGA.020.034', 11.50819, 7.82863, 19.1),
  ('Shanono', 'Kano', 'NGA.020.035', 12.06322, 7.92852, 15.3),
  ('Sumaila', 'Kano', 'NGA.020.036', 11.29939, 8.90608, 23.9),
  ('Takai', 'Kano', 'NGA.020.037', 11.51435, 9.14716, 16.6),
  ('Tarauni', 'Kano', 'NGA.020.038', 11.96011, 8.55469, 3.5),
  ('Tofa', 'Kano', 'NGA.020.039', 12.0055, 8.33744, 9.3),
  ('Tsanyawa', 'Kano', 'NGA.020.040', 12.28142, 8.00709, 15.7),
  ('Tudun Wada', 'Kano', 'NGA.020.041', 11.26269, 8.51032, 23.7),
  ('Ungogo', 'Kano', 'NGA.020.042', 12.09464, 8.53089, 10.1),
  ('Warawa', 'Kano', 'NGA.020.043', 11.89236, 8.79525, 12.9),
  ('Wudil', 'Kano', 'NGA.020.044', 11.73638, 8.85368, 12.9),
  ('Bakori', 'Katsina', 'NGA.021.001', 11.62332, 7.42708, 18.6),
  ('Batagarawa', 'Katsina', 'NGA.021.002', 12.86241, 7.56943, 15.5),
  ('Batsari', 'Katsina', 'NGA.021.003', 12.81396, 7.29323, 23.2),
  ('Baure', 'Katsina', 'NGA.021.004', 12.78725, 8.79178, 19.1),
  ('Bindawa', 'Katsina', 'NGA.021.005', 12.68105, 7.8852, 15.1),
  ('Charanchi', 'Katsina', 'NGA.021.006', 12.65775, 7.67669, 15.0),
  ('Dan Musa', 'Katsina', 'NGA.021.007', 12.2321, 7.27266, 19.2),
  ('Dandume', 'Katsina', 'NGA.021.008', 11.39844, 7.22022, 14.8),
  ('Danja', 'Katsina', 'NGA.021.009', 11.35639, 7.64992, 14.9),
  ('Daura', 'Katsina', 'NGA.021.010', 12.964, 8.26757, 9.4),
  ('Dutsi', 'Katsina', 'NGA.021.011', 12.92377, 8.15944, 12.2),
  ('Dutsin-Ma', 'Katsina', 'NGA.021.012', 12.46532, 7.52169, 17.2),
  ('Faskari', 'Katsina', 'NGA.021.013', 11.66406, 7.01586, 27.8),
  ('Funtua', 'Katsina', 'NGA.021.014', 11.55046, 7.26868, 13.9),
  ('Ingawa', 'Katsina', 'NGA.021.015', 12.58119, 8.12561, 19.0),
  ('Jibia', 'Katsina', 'NGA.021.016', 13.02843, 7.4567, 22.2),
  ('Kafur', 'Katsina', 'NGA.021.017', 11.72804, 7.77658, 21.6),
  ('Kaita', 'Katsina', 'NGA.021.018', 13.18087, 7.76849, 18.3),
  ('Kankara', 'Katsina', 'NGA.021.019', 11.98114, 7.36589, 25.3),
  ('Kankia', 'Katsina', 'NGA.021.020', 12.53758, 7.80956, 18.6),
  ('Katsina', 'Katsina', 'NGA.021.021', 13.02469, 7.62119, 8.2),
  ('Kurfi', 'Katsina', 'NGA.021.022', 12.64215, 7.48111, 16.3),
  ('Kusada', 'Katsina', 'NGA.021.023', 12.45652, 7.97681, 14.5),
  ('Mai''adua', 'Katsina', 'NGA.021.024', 13.10507, 8.22547, 16.9),
  ('Malumfashi', 'Katsina', 'NGA.021.025', 11.92, 7.71172, 19.2),
  ('Mani', 'Katsina', 'NGA.021.026', 12.89433, 7.86055, 17.5),
  ('Mashi', 'Katsina', 'NGA.021.027', 13.10313, 8.01473, 20.8),
  ('Matazu', 'Katsina', 'NGA.021.028', 12.24988, 7.62861, 15.7),
  ('Musawa', 'Katsina', 'NGA.021.029', 12.10676, 7.76354, 19.0),
  ('Rimi', 'Katsina', 'NGA.021.030', 12.78878, 7.71284, 14.9),
  ('Sabuwa', 'Katsina', 'NGA.021.031', 11.29247, 7.09885, 17.9),
  ('Safana', 'Katsina', 'NGA.021.032', 12.50857, 7.22112, 25.2),
  ('Sandamu', 'Katsina', 'NGA.021.033', 12.89696, 8.38022, 12.2),
  ('Zango', 'Katsina', 'NGA.021.034', 12.94932, 8.54134, 15.5),
  ('Aleiro', 'Kebbi', 'NGA.022.001', 12.32414, 4.42886, 12.4),
  ('Arewa-Dandi', 'Kebbi', 'NGA.022.002', 12.95586, 4.26132, 42.4),
  ('Argungu', 'Kebbi', 'NGA.022.003', 12.70366, 4.42553, 22.4),
  ('Augie', 'Kebbi', 'NGA.022.004', 12.93225, 4.53855, 22.9),
  ('Bagudo', 'Kebbi', 'NGA.022.005', 11.27781, 3.97369, 47.4),
  ('Birnin Kebbi', 'Kebbi', 'NGA.022.006', 12.44788, 4.27332, 22.2),
  ('Bunza', 'Kebbi', 'NGA.022.007', 12.19221, 3.88002, 22.5),
  ('Dandi', 'Kebbi', 'NGA.022.008', 11.89119, 3.802, 29.6),
  ('Fakai', 'Kebbi', 'NGA.022.009', 11.54138, 4.87508, 32.1),
  ('Gwandu', 'Kebbi', 'NGA.022.010', 12.54385, 4.68082, 22.0),
  ('Jega', 'Kebbi', 'NGA.022.011', 12.0447, 4.47273, 21.0),
  ('Kalgo', 'Kebbi', 'NGA.022.012', 12.32633, 4.06742, 16.7),
  ('Koko/Besse', 'Kebbi', 'NGA.022.013', 11.31331, 4.40542, 24.8),
  ('Maiyama', 'Kebbi', 'NGA.022.014', 11.84677, 4.36554, 24.7),
  ('Ngaski', 'Kebbi', 'NGA.022.015', 10.4528, 4.68377, 34.6),
  ('Sakaba', 'Kebbi', 'NGA.022.016', 11.10495, 5.55455, 25.8),
  ('Shanga', 'Kebbi', 'NGA.022.017', 11.07882, 4.60806, 35.3),
  ('Suru', 'Kebbi', 'NGA.022.018', 11.87474, 4.12132, 26.8),
  ('Wasagu/Danko', 'Kebbi', 'NGA.022.019', 11.4183, 5.65406, 43.3),
  ('Yauri', 'Kebbi', 'NGA.022.020', 10.87228, 4.77122, 7.5),
  ('Zuru', 'Kebbi', 'NGA.022.021', 11.43474, 5.26561, 17.9),
  ('Adavi', 'Kogi', 'NGA.023.001', 7.56853, 6.34581, 18.1),
  ('Ajaokuta', 'Kogi', 'NGA.023.002', 7.54399, 6.56963, 25.2),
  ('Ankpa', 'Kogi', 'NGA.023.003', 7.45717, 7.63122, 24.2),
  ('Bassa', 'Kogi', 'NGA.023.004', 7.81888, 7.07473, 29.8),
  ('Dekina', 'Kogi', 'NGA.023.005', 7.58272, 7.24615, 33.2),
  ('Ibaji', 'Kogi', 'NGA.023.006', 6.88251, 6.79679, 24.7),
  ('Idah', 'Kogi', 'NGA.023.007', 7.05661, 6.73352, 7.8),
  ('Igalamela-Odolu', 'Kogi', 'NGA.023.008', 7.04704, 7.09031, 31.1),
  ('Ijumu', 'Kogi', 'NGA.023.009', 7.85404, 5.91897, 24.2),
  ('Kabba/Bunu', 'Kogi', 'NGA.023.010', 8.26029, 6.23855, 35.1),
  ('Kogi', 'Kogi', 'NGA.023.011', 8.1809, 6.85162, 26.2),
  ('Lokoja', 'Kogi', 'NGA.023.012', 8.02436, 6.61355, 38.3),
  ('Mopa-Muro', 'Kogi', 'NGA.023.013', 8.14925, 5.89722, 19.5),
  ('Ofu', 'Kogi', 'NGA.023.014', 7.30792, 6.95185, 28.0),
  ('Ogori/Magongo', 'Kogi', 'NGA.023.015', 7.48326, 6.16067, 6.0),
  ('Okehi', 'Kogi', 'NGA.023.016', 7.74302, 6.33558, 17.4),
  ('Okene', 'Kogi', 'NGA.023.017', 7.45179, 6.3842, 11.7),
  ('Olamabolo', 'Kogi', 'NGA.023.018', 7.19203, 7.52053, 21.3),
  ('Omala', 'Kogi', 'NGA.023.019', 7.87056, 7.51573, 27.0),
  ('Yagba East', 'Kogi', 'NGA.023.020', 8.31857, 5.80766, 26.0),
  ('Yagba West', 'Kogi', 'NGA.023.021', 8.34904, 5.54884, 24.3),
  ('Asa', 'Kwara', 'NGA.024.001', 8.31389, 4.5174, 24.7),
  ('Baruten', 'Kwara', 'NGA.024.002', 9.34898, 3.48243, 66.6),
  ('Edu', 'Kwara', 'NGA.024.003', 8.85243, 5.22668, 34.1),
  ('Ekiti', 'Kwara', 'NGA.024.004', 8.08229, 5.28809, 14.8),
  ('Ifelodun', 'Kwara', 'NGA.024.005', 8.53494, 5.10137, 39.7),
  ('Ilorin East', 'Kwara', 'NGA.024.006', 8.62942, 4.78154, 14.4),
  ('Ilorin South', 'Kwara', 'NGA.024.007', 8.46527, 4.65482, 10.6),
  ('Ilorin West', 'Kwara', 'NGA.024.008', 8.46567, 4.51013, 8.3),
  ('Irepodun', 'Kwara', 'NGA.024.009', 8.16999, 4.87416, 17.9),
  ('Isin', 'Kwara', 'NGA.024.010', 8.24946, 5.04843, 17.0),
  ('Kaiama', 'Kwara', 'NGA.024.011', 9.29425, 4.21875, 56.4),
  ('Moro', 'Kwara', 'NGA.024.012', 8.83272, 4.54111, 37.8),
  ('Offa', 'Kwara', 'NGA.024.013', 8.15123, 4.68758, 6.6),
  ('Oke-Ero', 'Kwara', 'NGA.024.014', 8.22796, 5.31934, 14.1),
  ('Oyun', 'Kwara', 'NGA.024.015', 8.25806, 4.66477, 15.3),
  ('Pategi', 'Kwara', 'NGA.024.016', 8.58143, 5.96214, 36.5),
  ('Agege', 'Lagos', 'NGA.025.001', 6.61865, 3.31595, 2.3),
  ('Ajeromi-Ifelodun', 'Lagos', 'NGA.025.002', 6.45392, 3.33737, 2.4),
  ('Alimosho', 'Lagos', 'NGA.025.003', 6.56076, 3.24465, 9.2),
  ('Amuwo-Odofin', 'Lagos', 'NGA.025.004', 6.44293, 3.27762, 7.8),
  ('Apapa', 'Lagos', 'NGA.025.005', 6.44237, 3.36504, 3.0),
  ('Badagry', 'Lagos', 'NGA.025.006', 6.45434, 2.95725, 14.2),
  ('Epe', 'Lagos', 'NGA.025.007', 6.59293, 3.96608, 23.3),
  ('Eti-Osa', 'Lagos', 'NGA.025.008', 6.46832, 3.57703, 11.0),
  ('Ibeju/Lekki', 'Lagos', 'NGA.025.009', 6.49821, 3.84328, 14.6),
  ('Ifako-Ijaye', 'Lagos', 'NGA.025.010', 6.65722, 3.32767, 3.9),
  ('Ikeja', 'Lagos', 'NGA.025.011', 6.5932, 3.35851, 4.6),
  ('Ikorodu', 'Lagos', 'NGA.025.012', 6.60661, 3.54397, 14.6),
  ('Kosofe', 'Lagos', 'NGA.025.013', 6.58035, 3.41766, 7.0),
  ('Lagos Island', 'Lagos', 'NGA.025.014', 6.45548, 3.39462, 2.1),
  ('Lagos Mainland', 'Lagos', 'NGA.025.015', 6.4993, 3.39554, 4.2),
  ('Mushin', 'Lagos', 'NGA.025.016', 6.53076, 3.35266, 2.8),
  ('Ojo', 'Lagos', 'NGA.025.017', 6.44807, 3.1562, 8.5),
  ('Oshodi-Isolo', 'Lagos', 'NGA.025.018', 6.5268, 3.31124, 4.5),
  ('Shomolu', 'Lagos', 'NGA.025.019', 6.53581, 3.38918, 2.3),
  ('Surulere', 'Lagos', 'NGA.025.020', 6.49463, 3.34728, 3.0),
  ('Akwanga', 'Nasarawa', 'NGA.026.001', 9.0431, 8.32819, 20.7),
  ('Awe', 'Nasarawa', 'NGA.026.002', 8.11173, 9.22175, 34.8),
  ('Doma', 'Nasarawa', 'NGA.026.003', 8.26592, 8.31676, 33.8),
  ('Karu', 'Nasarawa', 'NGA.026.004', 9.13848, 7.78622, 36.4),
  ('Keana', 'Nasarawa', 'NGA.026.005', 8.17841, 8.83371, 23.1),
  ('Keffi', 'Nasarawa', 'NGA.026.006', 8.85687, 7.85919, 7.2),
  ('Kokona', 'Nasarawa', 'NGA.026.007', 8.8292, 8.08903, 34.2),
  ('Lafia', 'Nasarawa', 'NGA.026.008', 8.60234, 8.79394, 34.9),
  ('Nasarawa', 'Nasarawa', 'NGA.026.009', 8.28685, 7.75841, 47.2),
  ('Nasarawa-Eggon', 'Nasarawa', 'NGA.026.010', 8.75566, 8.39089, 24.0),
  ('Obi', 'Nasarawa', 'NGA.026.011', 8.37047, 8.67843, 21.6),
  ('Toto', 'Nasarawa', 'NGA.026.012', 8.26464, 7.19494, 37.0),
  ('Wamba', 'Nasarawa', 'NGA.026.013', 8.9692, 8.67858, 23.6),
  ('Agaie', 'Niger', 'NGA.027.001', 8.96921, 6.43252, 29.7),
  ('Agwara', 'Niger', 'NGA.027.002', 10.74645, 4.54006, 26.0),
  ('Bida', 'Niger', 'NGA.027.003', 9.09465, 6.01513, 4.9),
  ('Borgu', 'Niger', 'NGA.027.004', 10.28649, 4.10485, 71.8),
  ('Bosso', 'Niger', 'NGA.027.005', 9.58743, 6.35598, 26.4),
  ('Chanchaga', 'Niger', 'NGA.027.006', 9.61694, 6.53977, 5.4),
  ('Edati', 'Niger', 'NGA.027.007', 9.06012, 5.67874, 20.4),
  ('Gbako', 'Niger', 'NGA.027.008', 9.27177, 5.99642, 28.3),
  ('Gurara', 'Niger', 'NGA.027.009', 9.32131, 7.06608, 22.8),
  ('Katcha', 'Niger', 'NGA.027.010', 9.30045, 6.27163, 27.5),
  ('Kontagora', 'Niger', 'NGA.027.011', 10.41031, 5.51793, 28.5),
  ('Lapai', 'Niger', 'NGA.027.012', 8.50115, 6.62723, 37.3),
  ('Lavun', 'Niger', 'NGA.027.013', 9.3695, 5.65022, 34.5),
  ('Magama', 'Niger', 'NGA.027.014', 10.51002, 5.06543, 43.1),
  ('Mariga', 'Niger', 'NGA.027.015', 10.75838, 5.8347, 51.4),
  ('Mashegu', 'Niger', 'NGA.027.016', 9.95692, 5.21974, 65.3),
  ('Mokwa', 'Niger', 'NGA.027.017', 9.27945, 5.23853, 49.3),
  ('Muya', 'Niger', 'NGA.027.018', 9.87093, 7.03631, 30.9),
  ('Paikoro', 'Niger', 'NGA.027.019', 9.41366, 6.6202, 30.9),
  ('Rafi', 'Niger', 'NGA.027.020', 10.18309, 6.22404, 41.1),
  ('Rijau', 'Niger', 'NGA.027.021', 11.05475, 5.22095, 37.8),
  ('Shiroro', 'Niger', 'NGA.027.022', 10.20452, 6.6799, 49.0),
  ('Suleja', 'Niger', 'NGA.027.023', 9.18771, 7.17518, 7.7),
  ('Tafa', 'Niger', 'NGA.027.024', 9.30191, 7.29214, 10.5),
  ('Wushishi', 'Niger', 'NGA.027.025', 9.68724, 5.99604, 28.8),
  ('Abeokuta North', 'Ogun', 'NGA.028.001', 7.16523, 3.21232, 18.8),
  ('Abeokuta South', 'Ogun', 'NGA.028.002', 7.15471, 3.36971, 5.1),
  ('Ado-Odo/Ota', 'Ogun', 'NGA.028.003', 6.60877, 3.09597, 19.8),
  ('Egbado North', 'Ogun', 'NGA.028.004', 7.1107, 2.9396, 28.7),
  ('Egbado South', 'Ogun', 'NGA.028.005', 6.78427, 2.9505, 18.3),
  ('Ewekoro', 'Ogun', 'NGA.028.006', 6.94984, 3.19717, 16.9),
  ('Ifo', 'Ogun', 'NGA.028.007', 6.77518, 3.32679, 15.7),
  ('Ijebu East', 'Ogun', 'NGA.028.008', 6.85727, 4.29762, 31.5),
  ('Ijebu North', 'Ogun', 'NGA.028.009', 7.03595, 4.05846, 20.9),
  ('Ijebu North East', 'Ogun', 'NGA.028.010', 6.89018, 4.05133, 9.9),
  ('Ijebu Ode', 'Ogun', 'NGA.028.011', 6.71711, 3.97088, 8.1),
  ('Ikenne', 'Ogun', 'NGA.028.012', 6.93437, 3.65443, 8.2),
  ('Imeko-Afon', 'Ogun', 'NGA.028.013', 7.64343, 2.85154, 28.9),
  ('Ipokia', 'Ogun', 'NGA.028.014', 6.52696, 2.81109, 15.7),
  ('Obafemi-Owode', 'Ogun', 'NGA.028.015', 6.99424, 3.45378, 26.0),
  ('Odeda', 'Ogun', 'NGA.028.016', 7.3046, 3.58742, 25.7),
  ('Odogbolu', 'Ogun', 'NGA.028.017', 6.77637, 3.81324, 15.8),
  ('Ogun waterside', 'Ogun', 'NGA.028.018', 6.53034, 4.37238, 21.1),
  ('Remo North', 'Ogun', 'NGA.028.019', 7.00501, 3.72176, 9.8),
  ('Shagamu', 'Ogun', 'NGA.028.020', 6.78595, 3.598, 16.6),
  ('Akoko North East', 'Ondo', 'NGA.029.001', 7.56899, 5.94317, 12.6),
  ('Akoko North West', 'Ondo', 'NGA.029.002', 7.63766, 5.7997, 16.2),
  ('Akoko South East', 'Ondo', 'NGA.029.003', 7.43849, 5.90735, 10.1),
  ('Akoko South West', 'Ondo', 'NGA.029.004', 7.39607, 5.68075, 15.0),
  ('Akure North', 'Ondo', 'NGA.029.005', 7.21591, 5.33406, 17.6),
  ('Akure South', 'Ondo', 'NGA.029.006', 7.25897, 5.15835, 11.9),
  ('Ese-Odo', 'Ondo', 'NGA.029.007', 6.14628, 4.97223, 22.2),
  ('Idanre', 'Ondo', 'NGA.029.008', 6.99232, 5.15944, 29.6),
  ('Ifedore', 'Ondo', 'NGA.029.009', 7.37817, 5.09246, 12.1),
  ('Ilaje', 'Ondo', 'NGA.029.010', 6.28228, 4.72464, 21.7),
  ('Ile-Oluji-Okeigbo', 'Ondo', 'NGA.029.011', 7.28179, 4.88613, 16.5),
  ('Irele', 'Ondo', 'NGA.029.012', 6.50403, 5.01321, 20.2),
  ('Odigbo', 'Ondo', 'NGA.029.013', 6.79085, 4.85898, 29.3),
  ('Okitipupa', 'Ondo', 'NGA.029.014', 6.54501, 4.70024, 19.8),
  ('Ondo East', 'Ondo', 'NGA.029.015', 7.13506, 4.95663, 14.3),
  ('Ondo West', 'Ondo', 'NGA.029.016', 7.0077, 4.72889, 21.0),
  ('Ose', 'Ondo', 'NGA.029.017', 6.89421, 5.67943, 25.6),
  ('Owo', 'Ondo', 'NGA.029.018', 7.20899, 5.56775, 22.8),
  ('Aiyedade', 'Osun', 'NGA.030.001', 7.28951, 4.34481, 18.7),
  ('Aiyedire', 'Osun', 'NGA.030.002', 7.56228, 4.22534, 11.8),
  ('Atakumosa East', 'Osun', 'NGA.030.003', 7.45592, 4.76047, 14.6),
  ('Atakumosa West', 'Osun', 'NGA.030.004', 7.61214, 4.62841, 13.1),
  ('Boluwaduro', 'Osun', 'NGA.030.005', 7.92099, 4.81017, 8.3),
  ('Boripe', 'Osun', 'NGA.030.006', 7.81787, 4.63612, 8.1),
  ('Ede North', 'Osun', 'NGA.030.007', 7.73353, 4.50948, 6.8),
  ('Ede South', 'Osun', 'NGA.030.008', 7.66316, 4.4825, 9.9),
  ('Egbedore', 'Osun', 'NGA.030.009', 7.80959, 4.41066, 11.1),
  ('Ejigbo', 'Osun', 'NGA.030.010', 7.88074, 4.28258, 12.9),
  ('Ife Central', 'Osun', 'NGA.030.011', 7.53591, 4.53385, 7.1),
  ('Ife East', 'Osun', 'NGA.030.012', 7.4637, 4.59691, 9.4),
  ('Ife North', 'Osun', 'NGA.030.013', 7.42448, 4.46238, 20.3),
  ('Ife South', 'Osun', 'NGA.030.014', 7.18164, 4.58346, 18.4),
  ('Ifedayo', 'Osun', 'NGA.030.015', 7.98443, 4.99046, 8.0),
  ('Ifelodun', 'Osun', 'NGA.030.016', 7.91728, 4.63917, 7.4),
  ('Ila', 'Osun', 'NGA.030.017', 8.01486, 4.88534, 11.3),
  ('Ilesha East', 'Osun', 'NGA.030.018', 7.61397, 4.774, 5.6),
  ('Ilesha West', 'Osun', 'NGA.030.019', 7.64317, 4.72112, 4.4),
  ('Irepodun', 'Osun', 'NGA.030.020', 7.86278, 4.50931, 3.7),
  ('Irewole', 'Osun', 'NGA.030.021', 7.41854, 4.198, 11.0),
  ('Isokan', 'Osun', 'NGA.030.022', 7.2592, 4.20916, 14.1),
  ('Iwo', 'Osun', 'NGA.030.023', 7.66848, 4.1283, 11.2),
  ('Obokun', 'Osun', 'NGA.030.024', 7.79782, 4.76428, 15.3),
  ('Odo-Otin', 'Osun', 'NGA.030.025', 8.01141, 4.7422, 11.5),
  ('Ola-oluwa', 'Osun', 'NGA.030.026', 7.76924, 4.2119, 12.2),
  ('Olorunda', 'Osun', 'NGA.030.027', 7.88797, 4.57368, 7.1),
  ('Oriade', 'Osun', 'NGA.030.028', 7.43391, 4.89473, 14.5),
  ('Orolu', 'Osun', 'NGA.030.029', 7.90513, 4.47716, 7.1),
  ('Osogbo', 'Osun', 'NGA.030.030', 7.74547, 4.56121, 5.3),
  ('Afijio', 'Oyo', 'NGA.031.001', 7.76495, 3.85768, 12.3),
  ('Akinyele', 'Oyo', 'NGA.031.002', 7.57773, 3.90711, 16.5),
  ('Atiba', 'Oyo', 'NGA.031.003', 8.35922, 3.91177, 28.8),
  ('Atigbo', 'Oyo', 'NGA.031.004', 8.45304, 3.40127, 36.4),
  ('Egbeda', 'Oyo', 'NGA.031.005', 7.40608, 4.04412, 10.9),
  ('Ibadan North', 'Oyo', 'NGA.031.006', 7.42511, 3.9058, 4.2),
  ('Ibadan North East', 'Oyo', 'NGA.031.007', 7.38193, 3.91846, 2.5),
  ('Ibadan North West', 'Oyo', 'NGA.031.008', 7.4132, 3.86677, 2.3),
  ('Ibadan South East', 'Oyo', 'NGA.031.009', 7.35762, 3.90668, 2.5),
  ('Ibadan South West', 'Oyo', 'NGA.031.010', 7.36871, 3.86181, 4.7),
  ('Ibarapa Central', 'Oyo', 'NGA.031.011', 7.45505, 3.27174, 17.7),
  ('Ibarapa East', 'Oyo', 'NGA.031.012', 7.59422, 3.46455, 18.6),
  ('Ibarapa North', 'Oyo', 'NGA.031.013', 7.68701, 3.16478, 21.0),
  ('Ido', 'Oyo', 'NGA.031.014', 7.53278, 3.66115, 19.9),
  ('Irepo', 'Oyo', 'NGA.031.015', 9.0572, 3.86016, 21.2),
  ('Iseyin', 'Oyo', 'NGA.031.016', 7.9408, 3.58281, 28.8),
  ('Itesiwaju', 'Oyo', 'NGA.031.017', 8.2232, 3.51273, 26.6),
  ('Iwajowa', 'Oyo', 'NGA.031.018', 8.00552, 3.06348, 33.1),
  ('Kajola', 'Oyo', 'NGA.031.019', 8.00626, 3.35992, 16.6),
  ('Lagelu', 'Oyo', 'NGA.031.020', 7.55559, 4.06024, 11.2),
  ('Ogbomosho North', 'Oyo', 'NGA.031.021', 8.16483, 4.24053, 6.5),
  ('Ogbomosho South', 'Oyo', 'NGA.031.022', 8.11284, 4.20247, 3.6),
  ('Ogo Oluwa', 'Oyo', 'NGA.031.023', 8.0071, 4.19773, 13.1),
  ('Olorunsogo', 'Oyo', 'NGA.031.024', 8.74689, 4.05259, 22.0),
  ('Oluyole', 'Oyo', 'NGA.031.025', 7.22933, 3.88242, 17.5),
  ('Ona-Ara', 'Oyo', 'NGA.031.026', 7.28272, 4.05474, 12.3),
  ('Orelope', 'Oyo', 'NGA.031.027', 8.82781, 3.80195, 20.4),
  ('Ori Ire', 'Oyo', 'NGA.031.028', 8.37615, 4.19318, 30.5),
  ('Oyo East', 'Oyo', 'NGA.031.029', 7.74891, 4.00737, 12.8),
  ('Oyo West', 'Oyo', 'NGA.031.030', 7.89678, 3.80826, 16.5),
  ('Saki East', 'Oyo', 'NGA.031.031', 8.62647, 3.64949, 25.0),
  ('Saki West', 'Oyo', 'NGA.031.032', 8.70508, 3.36048, 29.3),
  ('Surulere', 'Oyo', 'NGA.031.033', 8.04918, 4.39816, 21.8),
  ('Barikin Ladi', 'Plateau', 'NGA.032.001', 9.62104, 8.97708, 21.4),
  ('Bassa', 'Plateau', 'NGA.032.002', 10.1412, 8.7984, 27.5),
  ('Bokkos', 'Plateau', 'NGA.032.003', 9.21806, 8.94098, 28.1),
  ('Jos East', 'Plateau', 'NGA.032.004', 9.89263, 9.12465, 21.7),
  ('Jos North', 'Plateau', 'NGA.032.005', 9.95753, 8.90639, 11.0),
  ('Jos South', 'Plateau', 'NGA.032.006', 9.79451, 8.85438, 16.1),
  ('Kanam', 'Plateau', 'NGA.032.007', 9.44818, 9.9515, 35.5),
  ('Kanke', 'Plateau', 'NGA.032.008', 9.40224, 9.66623, 20.8),
  ('Langtang North', 'Plateau', 'NGA.032.009', 9.17894, 9.79847, 18.9),
  ('Langtang South', 'Plateau', 'NGA.032.010', 8.5724, 9.81541, 23.4),
  ('Mangu', 'Plateau', 'NGA.032.011', 9.46941, 9.15013, 27.2),
  ('Mikang', 'Plateau', 'NGA.032.012', 9.0214, 9.66855, 19.0),
  ('Pankshin', 'Plateau', 'NGA.032.013', 9.25219, 9.35968, 25.6),
  ('Qua''an Pan', 'Plateau', 'NGA.032.014', 8.70786, 9.1519, 34.1),
  ('Riyom', 'Plateau', 'NGA.032.015', 9.53972, 8.69123, 19.5),
  ('Shendam', 'Plateau', 'NGA.032.016', 8.58834, 9.50664, 33.4),
  ('Wase', 'Plateau', 'NGA.032.017', 9.15659, 10.26857, 47.8),
  ('Abua/Odual', 'Rivers', 'NGA.033.001', 4.82704, 6.49159, 18.1),
  ('Ahoada East', 'Rivers', 'NGA.033.002', 5.09203, 6.64543, 12.1),
  ('Ahoada West', 'Rivers', 'NGA.033.003', 5.04746, 6.51538, 14.2),
  ('Akuku Toru', 'Rivers', 'NGA.033.004', 4.64844, 6.6513, 23.5),
  ('Andoni', 'Rivers', 'NGA.033.005', 4.49506, 7.38729, 10.7),
  ('Asari-Toru', 'Rivers', 'NGA.033.006', 4.7617, 6.83117, 7.3),
  ('Bonny', 'Rivers', 'NGA.033.007', 4.46142, 7.25807, 15.5),
  ('Degema', 'Rivers', 'NGA.033.008', 4.54357, 6.89586, 20.5),
  ('Eleme', 'Rivers', 'NGA.033.009', 4.77926, 7.14921, 7.9),
  ('Emohua', 'Rivers', 'NGA.033.010', 4.98047, 6.76385, 19.5),
  ('Etche', 'Rivers', 'NGA.033.011', 5.11014, 7.09106, 19.3),
  ('Gokana', 'Rivers', 'NGA.033.012', 4.65247, 7.28658, 7.8),
  ('Ikwerre', 'Rivers', 'NGA.033.013', 5.10108, 6.88953, 17.4),
  ('Khana', 'Rivers', 'NGA.033.014', 4.71308, 7.43661, 15.9),
  ('Obia/Akpor', 'Rivers', 'NGA.033.015', 4.8735, 7.04048, 10.9),
  ('Ogba/Egbema/Ndoni', 'Rivers', 'NGA.033.016', 5.39478, 6.66256, 21.0),
  ('Ogu/Bolo', 'Rivers', 'NGA.033.017', 4.6622, 7.19467, 7.1),
  ('Okrika', 'Rivers', 'NGA.033.018', 4.61429, 7.11924, 11.1),
  ('Omumma', 'Rivers', 'NGA.033.019', 5.01494, 7.21183, 8.5),
  ('Opobo/Nkoro', 'Rivers', 'NGA.033.020', 4.48282, 7.5319, 7.0),
  ('Oyigbo', 'Rivers', 'NGA.033.021', 4.8271, 7.33634, 10.6),
  ('Port-Harcourt', 'Rivers', 'NGA.033.022', 4.75409, 7.0366, 7.0),
  ('Tai', 'Rivers', 'NGA.033.023', 4.75897, 7.24994, 8.6),
  ('Binji', 'Sokoto', 'NGA.034.001', 13.20988, 4.87235, 19.5),
  ('Bodinga', 'Sokoto', 'NGA.034.002', 12.84161, 5.1832, 17.1),
  ('Dange-Shuni', 'Sokoto', 'NGA.034.003', 12.80418, 5.4323, 22.8),
  ('Gada', 'Sokoto', 'NGA.034.004', 13.73443, 5.61739, 27.4),
  ('Goronyo', 'Sokoto', 'NGA.034.006', 13.41097, 5.86516, 28.0),
  ('Gudu', 'Sokoto', 'NGA.034.007', 13.40941, 4.5028, 38.1),
  ('Gwadabawa', 'Sokoto', 'NGA.034.005', 13.39338, 5.34025, 21.5),
  ('Illela', 'Sokoto', 'NGA.034.008', 13.69563, 5.36057, 21.7),
  ('Isa', 'Sokoto', 'NGA.034.009', 13.19825, 6.62097, 31.5),
  ('Kebbe', 'Sokoto', 'NGA.034.010', 11.91618, 4.75409, 34.7),
  ('Kware', 'Sokoto', 'NGA.034.011', 13.25953, 5.23026, 16.5),
  ('Rabah', 'Sokoto', 'NGA.034.012', 12.98732, 5.68524, 33.1),
  ('Sabon Birni', 'Sokoto', 'NGA.034.013', 13.51194, 6.23599, 34.1),
  ('Shagari', 'Sokoto', 'NGA.034.014', 12.56853, 5.12461, 24.5),
  ('Silame', 'Sokoto', 'NGA.034.015', 12.99076, 4.80362, 19.1),
  ('Sokoto North', 'Sokoto', 'NGA.034.016', 13.08034, 5.21311, 4.3),
  ('Sokoto South', 'Sokoto', 'NGA.034.017', 13.03838, 5.26206, 3.6),
  ('Tambuwal', 'Sokoto', 'NGA.034.018', 12.353, 4.86865, 29.0),
  ('Tangaza', 'Sokoto', 'NGA.034.019', 13.50571, 4.97207, 32.9),
  ('Tureta', 'Sokoto', 'NGA.034.020', 12.46998, 5.55392, 32.5),
  ('Wamako', 'Sokoto', 'NGA.034.021', 13.08073, 5.097, 17.4),
  ('Wurno', 'Sokoto', 'NGA.034.022', 13.23897, 5.44798, 17.7),
  ('Yabo', 'Sokoto', 'NGA.034.023', 12.7774, 4.95946, 18.8),
  ('Ardo-Kola', 'Taraba', 'NGA.035.001', 8.85844, 11.09789, 32.2),
  ('Bali', 'Taraba', 'NGA.035.002', 8.29921, 11.2171, 64.7),
  ('Donga', 'Taraba', 'NGA.035.003', 7.70456, 10.15096, 37.3),
  ('Gashaka', 'Taraba', 'NGA.035.004', 7.46687, 11.43324, 62.6),
  ('Gassol', 'Taraba', 'NGA.035.005', 8.42232, 10.49019, 50.4),
  ('Ibi', 'Taraba', 'NGA.035.006', 8.22958, 9.73767, 35.0),
  ('Jalingo', 'Taraba', 'NGA.035.007', 8.95692, 11.29199, 9.3),
  ('Karim-Lamido', 'Taraba', 'NGA.035.008', 9.31574, 10.85825, 55.1),
  ('Kurmi', 'Taraba', 'NGA.035.009', 7.30886, 10.73608, 45.1),
  ('Lau', 'Taraba', 'NGA.035.010', 9.23032, 11.4907, 27.6),
  ('Sardauna', 'Taraba', 'NGA.035.011', 6.80169, 11.29498, 46.0),
  ('Takum', 'Taraba', 'NGA.035.012', 7.40005, 10.03621, 33.1),
  ('Ussa', 'Taraba', 'NGA.035.013', 7.07582, 10.0149, 26.0),
  ('Wukari', 'Taraba', 'NGA.035.014', 8.05107, 10.01237, 42.5),
  ('Yorro', 'Taraba', 'NGA.035.015', 8.97076, 11.4545, 24.2),
  ('Zing', 'Taraba', 'NGA.035.016', 8.88975, 11.76045, 21.7),
  ('Bade', 'Yobe', 'NGA.036.001', 12.76922, 10.6522, 19.5),
  ('Bursari', 'Yobe', 'NGA.036.002', 12.71719, 11.42322, 41.8),
  ('Damaturu', 'Yobe', 'NGA.036.003', 11.80913, 12.03602, 32.8),
  ('Fika', 'Yobe', 'NGA.036.004', 11.43915, 11.15992, 31.4),
  ('Fune', 'Yobe', 'NGA.036.005', 11.73318, 11.54154, 50.1),
  ('Geidam', 'Yobe', 'NGA.036.006', 12.63471, 12.1556, 42.0),
  ('Gujba', 'Yobe', 'NGA.036.007', 11.35172, 11.91193, 39.9),
  ('Gulani', 'Yobe', 'NGA.036.008', 11.04082, 11.65215, 31.2),
  ('Jakusko', 'Yobe', 'NGA.036.009', 12.33783, 10.97007, 40.2),
  ('Karasuwa', 'Yobe', 'NGA.036.010', 12.98691, 10.76232, 24.7),
  ('Machina', 'Yobe', 'NGA.036.011', 13.1075, 10.12451, 24.2),
  ('Nangere', 'Yobe', 'NGA.036.012', 11.91243, 10.92761, 21.9),
  ('Nguru', 'Yobe', 'NGA.036.013', 12.99386, 10.38151, 19.3),
  ('Potiskum', 'Yobe', 'NGA.036.014', 11.68111, 11.15758, 16.2),
  ('Tarmua', 'Yobe', 'NGA.036.015', 12.20202, 11.83859, 45.5),
  ('Yunusari', 'Yobe', 'NGA.036.016', 13.07766, 11.77713, 41.8),
  ('Yusufari', 'Yobe', 'NGA.036.017', 13.16453, 11.1268, 42.0),
  ('Anka', 'Zamfara', 'NGA.037.001', 11.82351, 6.03963, 34.2),
  ('Bakura', 'Zamfara', 'NGA.037.002', 12.63251, 5.87018, 26.2),
  ('Birnin Magaji', 'Zamfara', 'NGA.037.003', 12.44195, 6.90254, 23.8),
  ('Bukkuyum', 'Zamfara', 'NGA.037.004', 11.9128, 5.5649, 38.9),
  ('Bungudu', 'Zamfara', 'NGA.037.005', 12.29282, 6.54514, 30.5),
  ('Gummi', 'Zamfara', 'NGA.037.006', 12.09117, 5.14573, 34.6),
  ('Gusau', 'Zamfara', 'NGA.037.007', 11.42907, 6.77225, 35.2),
  ('Kaura Namoda', 'Zamfara', 'NGA.037.008', 12.55365, 6.56416, 19.9),
  ('Maradun', 'Zamfara', 'NGA.037.009', 12.826, 6.21932, 35.5),
  ('Maru', 'Zamfara', 'NGA.037.010', 11.29228, 6.41404, 57.5),
  ('Shinkafi', 'Zamfara', 'NGA.037.011', 12.99335, 6.59925, 18.9),
  ('Talata Mafara', 'Zamfara', 'NGA.037.012', 12.35866, 6.04784, 25.9),
  ('Tsafe', 'Zamfara', 'NGA.037.013', 11.94491, 6.93498, 28.8),
  ('Zurmi', 'Zamfara', 'NGA.037.014', 12.82633, 6.83977, 35.1)) as v (name, state, code, lat, lng, radius);

-- The starting areas, and the LGAs that cover them.
create temporary table area_moves (old_name text, lga text) on commit drop;
insert into area_moves values
  ('Ikeja and Maryland', 'Ikeja'),
  ('Lekki and Victoria Island', 'Eti-Osa'),
  ('Yaba and Surulere', 'Lagos Mainland'),
  ('Yaba and Surulere', 'Surulere');

update public.service_areas n set active = true, recruiting = false, opened_at = now()
from area_moves m join public.service_areas o on o.name = m.old_name and o.lga_code is null and o.active
where n.state = 'Lagos' and n.name = m.lga;

-- Anything pointing at a starting area points at the first LGA it moved to.
with first_move as (
  select distinct on (o.id) o.id as old_id, n.id as new_id
  from area_moves m
  join public.service_areas o on o.name = m.old_name and o.lga_code is null
  join public.service_areas n on n.state = 'Lagos' and n.name = m.lga
  order by o.id, m.lga
)
update public.caregivers c set home_area_id = f.new_id from first_move f where c.home_area_id = f.old_id;
with first_move as (
  select distinct on (o.id) o.id as old_id, n.id as new_id
  from area_moves m
  join public.service_areas o on o.name = m.old_name and o.lga_code is null
  join public.service_areas n on n.state = 'Lagos' and n.name = m.lga
  order by o.id, m.lga
)
update public.care_recipients r set area_id = f.new_id from first_move f where r.area_id = f.old_id;
with first_move as (
  select distinct on (o.id) o.id as old_id, n.id as new_id
  from area_moves m
  join public.service_areas o on o.name = m.old_name and o.lga_code is null
  join public.service_areas n on n.state = 'Lagos' and n.name = m.lga
  order by o.id, m.lga
)
update public.booking_requests r set area_id = f.new_id from first_move f where r.area_id = f.old_id;

-- Only LGAs remain. This fails, and nothing changes, if another hand-made area is still in use.
delete from public.service_areas where lga_code is null;
alter table public.service_areas alter column lga_code set not null;

update public.settings
set value = '2',
    description = 'Approved caregivers who must live in an LGA before it opens to families by itself. Below this, an open LGA stays open and the team is emailed.'
where key = 'area_ready_caregivers';

-- ---------------------------------------------------------------------------
-- Families waiting for an LGA
-- ---------------------------------------------------------------------------
alter table public.care_waitlist
  add column area_id uuid references public.service_areas (id) on delete set null;
create index care_waitlist_area on public.care_waitlist (area_id, status);

-- Emails the families waiting in an LGA that has just opened, once each.
create or replace function private.notify_area_waitlist(p_area_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  a public.service_areas;
begin
  select * into a from public.service_areas where id = p_area_id;
  if a.id is null or not a.active then
    return;
  end if;
  insert into public.notifications (profile_id, channel, template, payload, to_address, dedupe_key)
  select null, 'email', 'area_opened',
         jsonb_build_object('to_first', split_part(trim(w.full_name), ' ', 1), 'area', a.name),
         w.email, 'area_opened:' || w.id || ':' || a.id
  from public.care_waitlist w
  where w.area_id = a.id and w.status = 'waiting'
  on conflict (dedupe_key) where dedupe_key is not null do nothing;
  update public.care_waitlist set status = 'notified', notified_area_id = a.id, notified_at = now()
  where area_id = a.id and status = 'waiting';
end;
$$;

-- Opens an LGA once enough approved caregivers live there, unless an admin paused it.
create or replace function private.area_check(p_area_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  a public.service_areas;
  need integer := greatest(1, coalesce(private.setting_num('area_ready_caregivers'), 2)::integer);
  n integer;
begin
  select * into a from public.service_areas where id = p_area_id for update;
  if a.id is null or a.active or not a.auto_open then
    return;
  end if;
  select count(*) into n from public.caregivers where home_area_id = a.id and status = 'approved';
  if n < need then
    return;
  end if;
  update public.service_areas set active = true, recruiting = false, opened_at = now() where id = a.id;
  perform private.enqueue_staff('area_opened_staff',
    jsonb_build_object('area', a.name, 'state', a.state, 'caregivers', n),
    'area_opened_staff:' || a.id || ':' || to_char(now(), 'YYYYMMDDHH24MISS'));
end;
$$;

-- An open LGA that has dropped below the number stays open; the team hears about it.
create or replace function private.area_thin_check(p_area_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  a public.service_areas;
  need integer := greatest(1, coalesce(private.setting_num('area_ready_caregivers'), 2)::integer);
  n integer;
begin
  select * into a from public.service_areas where id = p_area_id;
  if a.id is null or not a.active then
    return;
  end if;
  select count(*) into n from public.caregivers where home_area_id = a.id and status = 'approved';
  if n >= need then
    return;
  end if;
  perform private.enqueue_staff('area_thin_staff',
    jsonb_build_object('area', a.name, 'state', a.state, 'caregivers', n, 'need', need),
    'area_thin:' || a.id || ':' || n || ':' || to_char(now(), 'YYYYMMDDHH24MISS'));
end;
$$;

create or replace function private.caregivers_area_check()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' and new.home_area_id is not null then
    perform private.area_check(new.home_area_id);
  end if;
  if tg_op = 'UPDATE' and old.status = 'approved' and old.home_area_id is not null
     and (new.status <> 'approved' or new.home_area_id is distinct from old.home_area_id) then
    perform private.area_thin_check(old.home_area_id);
  end if;
  return null;
end;
$$;
create trigger caregivers_area_check after insert or update of status, home_area_id on public.caregivers
  for each row execute function private.caregivers_area_check();

-- Opening (by hand or by itself) emails the waitlist; switching auto-open back on may open it now.
create or replace function private.service_areas_changed()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.active and not old.active then
    perform private.notify_area_waitlist(new.id);
  elsif new.auto_open and not old.auto_open and not new.active then
    perform private.area_check(new.id);
  end if;
  return null;
end;
$$;
create trigger service_areas_changed after update of active, auto_open on public.service_areas
  for each row execute function private.service_areas_changed();

-- Keep the stage columns in step: an open LGA is not recruiting, a closed one is.
create or replace function private.service_areas_stage()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.recruiting := not new.active;
  if new.active and (tg_op = 'INSERT' or not old.active) then
    new.opened_at := now();
  end if;
  return new;
end;
$$;
create trigger service_areas_stage before insert or update of active on public.service_areas
  for each row execute function private.service_areas_stage();

revoke all on function private.notify_area_waitlist(uuid), private.area_check(uuid), private.area_thin_check(uuid) from public, anon, authenticated;

commit;
