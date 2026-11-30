import { ConfigService } from '@nestjs/config';
import type { SettingsService } from '@ops/settings/settings.service';

/**
 * Cấu hình gửi mail — nguồn DUY NHẤT.
 *
 * Trước đây khối này được chép tay vào hai chỗ (app.module và auth.module) và
 * hai bản đã lệch nhau: bản trong auth.module thiếu `defaults.from`, mà đúng
 * bản đó mới là bản AuthService dùng để gửi OTP. Kết quả là mail đăng ký không
 * có người gửi dù SMTP điền đúng. Chép tay hai lần thì sớm muộn cũng lệch, nên
 * cả hai chỗ nay gọi vào đây.
 *
 * VÌ SAO TÁCH `EMAIL_FROM` KHỎI `EMAIL_USER`:
 *
 * Hai thứ này KHÔNG phải một. `EMAIL_USER` là tài khoản đăng nhập vào máy chủ
 * SMTP; `EMAIL_FROM` là địa chỉ người nhận nhìn thấy. Gmail cho phép chúng khác
 * nhau qua tính năng "Gửi thư bằng địa chỉ" (Settings > Accounts > Send mail
 * as): xác minh xong một bí danh thì đăng nhập bằng tài khoản gốc vẫn đặt được
 * From là bí danh đó.
 *
 * Bản cũ dựng From từ chính EMAIL_USER, nên một tên miền riêng đã xác minh vẫn
 * không dùng được: hoặc là điền tên miền vào EMAIL_USER và không đăng nhập
 * được, hoặc là điền Gmail vào và người nhận thấy Gmail cá nhân.
 *
 * ⚠️ Đặt From sang tên miền riêng thì tên miền đó PHẢI cho phép Google gửi thay,
 * không thì SPF trượt và thư rơi vào spam. Bản ghi TXT của tên miền cần có
 * `include:_spf.google.com`.
 */
export async function mailerConfig(
  configService: ConfigService,
  settingsService?: SettingsService,
) {
  let db: Record<string, string> = {};
  if (settingsService) {
    try {
      db = await settingsService.getMany([
        'smtp_host',
        'smtp_port',
        'smtp_user',
        'smtp_pass',
        'smtp_from_name',
        'smtp_from_email',
      ]);
    } catch {
      // Nếu DB chưa sẵn sàng lúc boot thì fallback về biến môi trường
    }
  }

  const host =
    db.smtp_host?.trim() ||
    configService.get<string>('EMAIL_HOST') ||
    'smtp.gmail.com';
  const port =
    Number(db.smtp_port?.trim() || configService.get('EMAIL_PORT')) || 587;
  const user =
    db.smtp_user?.trim() || configService.get<string>('EMAIL_USER');
  const pass =
    db.smtp_pass?.trim() || configService.get<string>('EMAIL_APP_PASSWORD');
  const fromEmail =
    db.smtp_from_email?.trim() ||
    configService.get<string>('EMAIL_FROM') ||
    user;
  const fromName = db.smtp_from_name?.trim() || 'Zoldify';

  return {
    transport: {
      host,
      port,
      // Cổng 465 nói SMTP qua TLS ngay từ đầu; 587 mở trần rồi nâng cấp bằng
      // STARTTLS. Đặt cứng `secure: false` như bản cũ thì ai chuyển sang 465
      // sẽ treo cho tới lúc hết giờ, không có thông báo nào.
      secure: port === 465,
      auth: { user, pass },
    },
    defaults: { from: `"${fromName}" <${fromEmail}>` },
  };
}
