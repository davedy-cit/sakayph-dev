-- Sakay.ph MySQL Initialization Script
-- Run this on first database creation

-- Set character set and collation
SET NAMES utf8mb4;
SET CHARACTER SET utf8mb4;

-- Create database if not exists
CREATE DATABASE IF NOT EXISTS `sakayph`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `sakayph`;

-- Create user if not exists (for production, use proper user management)
-- CREATE USER IF NOT EXISTS 'sakayph'@'%' IDENTIFIED BY 'sakayph123';
-- GRANT ALL PRIVILEGES ON `sakayph`.* TO 'sakayph'@'%';
-- FLUSH PRIVILEGES;

-- Set SQL mode for strict compliance
SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_DATE,NO_ZERO_IN_DATE,ERROR_FOR_DIVISION_BY_ZERO';
SET GLOBAL sql_mode = 'STRICT_TRANS_TABLES,NO_ZERO_DATE,NO_ZERO_IN_DATE,ERROR_FOR_DIVISION_BY_ZERO';

-- Set time zone
SET time_zone = '+08:00'; -- Philippines Time

-- Optimize for InnoDB
SET GLOBAL innodb_buffer_pool_size = 1073741824; -- 1GB
-- SET GLOBAL innodb_log_file_size = 268435456; -- 256MB (read-only in MySQL 8.0, configure via my.cnf)
SET GLOBAL innodb_flush_log_at_trx_commit = 1;
SET GLOBAL innodb_file_per_table = 1;

-- Performance settings
SET GLOBAL max_connections = 200;
-- query_cache_type/query_cache_size removed in MySQL 8.0

-- Show status
SHOW VARIABLES LIKE 'character_set%';
SHOW VARIABLES LIKE 'collation%';
SELECT @@sql_mode;