-- Seed the initial cross-discipline skill choices. Existing custom profile
-- values remain valid and are never removed by this taxonomy migration.
insert into studos_v2.profile_taxonomy_options (domain_key, domain_label, option_type, label)
select seed.domain_key, seed.domain_label, 'skill', seed.label
from (values
  ('mechanical', 'Mechanical', 'SolidWorks'),
  ('mechanical', 'Mechanical', 'CATIA'),
  ('mechanical', 'Mechanical', 'ANSYS'),
  ('mechanical', 'Mechanical', 'CAD'),
  ('mechanical', 'Mechanical', 'CFD'),
  ('mechanical', 'Mechanical', 'CNC Machining'),
  ('civil', 'Civil', 'Revit'),
  ('civil', 'Civil', 'STAAD.Pro'),
  ('civil', 'Civil', 'ETABS'),
  ('civil', 'Civil', 'Surveying'),
  ('civil', 'Civil', 'BIM'),
  ('cybersecurity', 'Cybersecurity', 'Network Security'),
  ('cybersecurity', 'Cybersecurity', 'Cryptography'),
  ('cybersecurity', 'Cybersecurity', 'Digital Forensics'),
  ('cybersecurity', 'Cybersecurity', 'Wireshark'),
  ('software_it', 'Software & IT', 'React'),
  ('software_it', 'Software & IT', 'Python'),
  ('software_it', 'Software & IT', 'Java'),
  ('software_it', 'Software & IT', 'SQL'),
  ('software_it', 'Software & IT', 'Cloud Computing'),
  ('ai_data_science', 'AI & Data Science', 'Machine Learning'),
  ('ai_data_science', 'AI & Data Science', 'PyTorch'),
  ('ai_data_science', 'AI & Data Science', 'Computer Vision'),
  ('ai_data_science', 'AI & Data Science', 'MLOps'),
  ('electronics', 'Electronics', 'PCB Design'),
  ('electronics', 'Electronics', 'VLSI-related skills'),
  ('electronics', 'Electronics', 'Embedded Systems'),
  ('electronics', 'Electronics', 'Arduino'),
  ('electrical', 'Electrical', 'Power Systems'),
  ('electrical', 'Electrical', 'PLC'),
  ('electrical', 'Electrical', 'SCADA'),
  ('electrical', 'Electrical', 'Motor Control'),
  ('design', 'Design', 'Figma'),
  ('design', 'Design', 'UI/UX'),
  ('design', 'Design', 'Blender'),
  ('design', 'Design', 'Prototyping'),
  ('business', 'Business', 'Entrepreneurship-related skills'),
  ('business', 'Business', 'Marketing'),
  ('business', 'Business', 'Project Management'),
  ('research', 'Research', 'Research Methodology'),
  ('research', 'Research', 'Technical Writing'),
  ('research', 'Research', 'Experimental Design')
) as seed(domain_key, domain_label, label)
where not exists (
  select 1 from studos_v2.profile_taxonomy_options existing
  where existing.domain_key = seed.domain_key
    and existing.option_type = 'skill'
    and lower(existing.label) = lower(seed.label)
);
