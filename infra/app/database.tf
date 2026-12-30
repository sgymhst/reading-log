# DB のパスワードは一時的な値(ephemeral)として作り、tfstate にも plan にも残さない
ephemeral "random_password" "db" {
  length  = 32
  special = false # 接続文字列にそのまま入れられる文字だけにする
}

resource "aws_security_group" "db" {
  name_prefix = "${var.name}-db-"
  description = "RDS: PostgreSQL from the app server only"
  vpc_id      = aws_vpc.main.id

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_vpc_security_group_ingress_rule" "db_from_app" {
  security_group_id            = aws_security_group.db.id
  referenced_security_group_id = aws_security_group.app.id
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
  description                  = "PostgreSQL from the app server"
}

resource "aws_db_subnet_group" "main" {
  name       = var.name
  subnet_ids = aws_subnet.private[*].id
}

resource "aws_db_instance" "main" {
  identifier = "${var.name}-db"

  engine         = "postgres"
  engine_version = var.db_engine_version
  instance_class = var.db_instance_class

  allocated_storage = 20
  storage_type      = "gp3"
  storage_encrypted = true

  db_name  = "reading_log"
  username = "reading_log"

  password_wo         = ephemeral.random_password.db.result
  password_wo_version = var.db_password_version

  db_subnet_group_name   = aws_db_subnet_group.main.name
  vpc_security_group_ids = [aws_security_group.db.id]
  publicly_accessible    = false
  multi_az               = false

  backup_retention_period = 1

  # 展示用。消すときに記録を残さない(設計書 8 章)。destroy すると全部失われる
  deletion_protection = false
  skip_final_snapshot = true

  auto_minor_version_upgrade = true

  lifecycle {
    # マイナーバージョンは AWS が自動で上げる
    ignore_changes = [engine_version]
  }
}
