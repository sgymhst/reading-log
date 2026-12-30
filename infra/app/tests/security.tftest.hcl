# 入口の守りと、設計で決めた値を確かめる。mock provider なので AWS には接続せず、何も作らない

mock_provider "aws" {
  mock_data "aws_iam_policy_document" {
    defaults = {
      json = "{\"Version\":\"2012-10-17\",\"Statement\":[]}"
    }
  }
  mock_data "aws_availability_zones" {
    defaults = {
      names = ["ap-southeast-2a", "ap-southeast-2b"]
    }
  }
  mock_data "aws_caller_identity" {
    defaults = {
      account_id = "123456789012"
    }
  }
}

mock_provider "random" {}

override_data {
  target = data.aws_ec2_managed_prefix_list.cloudfront
  values = { id = "pl-cloudfront" }
}

run "entrance" {
  assert {
    condition = (
      aws_vpc_security_group_ingress_rule.app_from_cloudfront.prefix_list_id == "pl-cloudfront"
      && aws_vpc_security_group_ingress_rule.app_from_cloudfront.cidr_ipv4 == null
      && aws_vpc_security_group_ingress_rule.app_from_cloudfront.from_port == 80
      && aws_vpc_security_group_ingress_rule.app_from_cloudfront.to_port == 80
    )
    error_message = "EC2 の入口は、CloudFront の一覧からの 80 番だけにすること"
  }

  assert {
    condition     = aws_db_instance.main.publicly_accessible == false
    error_message = "RDS を公開しないこと"
  }

  assert {
    condition     = one(one(aws_cloudfront_distribution.main.origin).custom_header).name == "X-Origin-Secret"
    error_message = "CloudFront がオリジンに秘密のヘッダーを付けること"
  }
}

run "responses_are_not_shared" {
  assert {
    condition     = one(aws_cloudfront_distribution.main.default_cache_behavior).cache_policy_id == "4135ea2d-6df8-44a3-9df3-4b5a84be39ad"
    error_message = "利用者ごとに違う返事をキャッシュしないこと"
  }

  assert {
    condition     = one(aws_cloudfront_distribution.main.default_cache_behavior).viewer_protocol_policy == "redirect-to-https"
    error_message = "HTTP は HTTPS へ転送すること"
  }

  assert {
    condition = (
      length(setsubtract([403, 404, 500, 502, 503, 504], [for r in aws_cloudfront_distribution.main.custom_error_response : r.error_code])) == 0
      && alltrue([for r in aws_cloudfront_distribution.main.custom_error_response : r.error_caching_min_ttl == 0])
    )
    error_message = "エラーの返事をキャッシュしないこと(他の人の 404 が本人に返る)"
  }
}

run "boot_script_fits" {
  command = plan

  assert {
    condition     = length(local.user_data) < 8000
    error_message = "user_data は 16KB が上限。日本語は 1 文字 3 バイトなので、余裕を持たせる"
  }
}
