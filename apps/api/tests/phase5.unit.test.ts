import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  ConnectionRequestInputSchema,
  FellowshipInputSchema,
  FellowshipSubmissionInputSchema,
} from '@naffs/shared';
import { createApp } from '../src/app.js';
import { buildInstitutionInitialismRegex } from '../src/modules/orgs/orgs.service.js';

describe('Phase 5 Find a Fellowship — Connection Requests, Schedules, Abbreviations & Moderation', () => {
  it('matches Nigerian institution names from short abbreviations (UI, OAU, ABU, FUTA)', () => {
    const uiRegex = buildInstitutionInitialismRegex('UI');
    expect(uiRegex?.test('University of Ibadan')).toBe(true);
    expect(uiRegex?.test('University of Lagos')).toBe(false);

    const oauRegex = buildInstitutionInitialismRegex('OAU');
    expect(oauRegex?.test('Obafemi Awolowo University')).toBe(true);

    const abuRegex = buildInstitutionInitialismRegex('ABU');
    expect(abuRegex?.test('Ahmadu Bello University')).toBe(true);

    const futaRegex = buildInstitutionInitialismRegex('FUTA');
    expect(futaRegex?.test('Federal University of Technology, Akure')).toBe(true);
  });

  it('validates multiple weekly schedules on FellowshipInputSchema', () => {
    const parsed = FellowshipInputSchema.safeParse({
      institutionId: '507f1f77bcf86cd799439011',
      stateId: '507f1f77bcf86cd799439012',
      slug: 'main-campus',
      campusName: 'Main Campus',
      meetingInfo: {
        venue: 'Chapel Annex, Behind Faculty of Science',
        schedules: [
          { label: 'Bible Study', day: 'Wednesdays', time: '5:00 PM' },
          { label: 'Sunday Worship', day: 'Sundays', time: '8:00 AM', venue: 'Main Auditorium' },
        ],
      },
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.meetingInfo.schedules).toHaveLength(2);
    }
  });
  it('validates ConnectionRequestInputSchema and enforces anti-spam honeypot', () => {
    expect(
      ConnectionRequestInputSchema.safeParse({
        fellowshipId: '507f1f77bcf86cd799439011',
        studentName: 'Tolu Adesina',
        contact: '08031234567',
        message: 'I just resumed 100L and would love to join fellowship this week.',
        website: '',
      }).success,
    ).toBe(true);

    // Non-empty honeypot must fail validation
    expect(
      ConnectionRequestInputSchema.safeParse({
        fellowshipId: '507f1f77bcf86cd799439011',
        studentName: 'Spam Bot',
        contact: 'spam@bot.example',
        website: 'https://spam.example',
      }).success,
    ).toBe(false);
  });

  it('validates FellowshipSubmissionInputSchema and enforces anti-spam honeypot', () => {
    expect(
      FellowshipSubmissionInputSchema.safeParse({
        stateId: 'oyo',
        institutionName: 'Ladoke Akintola University of Technology',
        institutionType: 'university',
        campusName: 'Ogbomoso Main Campus',
        meetingSummary: 'Wednesdays 5pm, Engineering Lecture Theatre',
        contactName: 'Pharez Oyelade',
        contactChannel: '08023456789',
        website: '',
      }).success,
    ).toBe(true);

    expect(
      FellowshipSubmissionInputSchema.safeParse({
        stateId: 'oyo',
        institutionName: 'Bot School',
        institutionType: 'university',
        contactName: 'Bot',
        contactChannel: 'bot@example.com',
        website: 'filled-by-bot',
      }).success,
    ).toBe(false);
  });

  it('rejects invalid connection request / submission payloads and protects admin moderation endpoints', async () => {
    const { app } = createApp();

    // Public honeypot / invalid body rejected with 400
    const badReq = await request(app).post('/api/v1/orgs/connection-requests').send({
      fellowshipId: '507f1f77bcf86cd799439011',
      studentName: 'Bot',
      contact: '08011112222',
      website: 'http://spam.tld',
    });
    expect(badReq.status).toBe(400);

    const badSub = await request(app).post('/api/v1/orgs/submissions').send({
      stateId: 'lagos',
      institutionName: 'A',
      contactName: 'B',
      contactChannel: '123',
    });
    expect(badSub.status).toBe(400);

    // Admin moderation routes require auth
    expect((await request(app).get('/api/v1/admin/orgs/connection-requests')).status).toBe(401);
    expect((await request(app).get('/api/v1/admin/orgs/submissions')).status).toBe(401);
    expect(
      (
        await request(app)
          .post('/api/v1/admin/orgs/submissions/507f1f77bcf86cd799439011/approve')
          .send({})
      ).status,
    ).toBe(401);
  });
});
