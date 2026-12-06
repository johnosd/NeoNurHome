-- Executado só na primeira criação do volume: banco separado para os testes automatizados.
CREATE DATABASE neonur_test OWNER neonur;
-- Banco do E2E de acesso (scripts/dev/seed-access-e2e.py também o cria se faltar).
CREATE DATABASE neonur_e2e OWNER neonur;
