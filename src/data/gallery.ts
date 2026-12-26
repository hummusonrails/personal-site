export const gallery = [
  {
    file: 'new_home_picture.png', width: 2048, height: 2023, position: '50% 50%',
    alt: 'Ben and a developer working through an example on a laptop',
    caption: 'Working through code together at a workshop.',
  },
  {
    file: 'ben_and_matz.jpeg', width: 646, height: 862, position: '50% 32%',
    alt: 'Ben with Yukihiro Matsumoto, creator of Ruby',
    caption: 'With Yukihiro “Matz” Matsumoto, the creator of Ruby.',
  },
  {
    file: 'ben-event.webp', width: 1240, height: 744, position: '68% 50%',
    alt: 'Ben on the conference floor',
    caption: 'Between sessions on the conference floor.',
  },
  {
    file: 'about_image.png', width: 646, height: 600, position: '50% 35%',
    alt: 'A black and white photograph of Ben speaking into a microphone',
    caption: 'Back on stage.',
  },
  {
    file: 'with_group.jpeg', width: 4000, height: 2452, position: '48% 45%',
    alt: 'Ben talking with a group of developers at a community event',
    caption: 'Talking with developers after a session.',
  },
];
export const galleryWidths = (width: number) => [480, Math.min(860, width), ...(width > 860 ? [Math.min(1240, width)] : [])];
