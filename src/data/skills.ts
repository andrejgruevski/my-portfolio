export interface SkillCategory {
  title: string;
  skills: string[];
}

export const skillCategories: SkillCategory[] = [
  {
    title: 'Programming Languages',
    skills: ['Java', 'C/C++', 'JavaScript', 'TypeScript', 'SQL'],
  },
  {
    title: 'Frontend Development',
    skills: ['HTML5', 'CSS3', 'React.js', 'jQuery'],
  },
  {
    title: 'Backend Development',
    skills: ['Spring Boot', 'Spring MVC', 'Spring Data JPA', 'Thymeleaf', 'Node.js', 'REST APIs'],
  },
  {
    title: 'Databases',
    skills: ['PostgreSQL', 'H2'],
  },
  {
    title: 'DevOps & Tools',
    skills: ['Git & GitHub', 'Docker', 'Docker Compose', 'Linux', 'Bash', 'Maven', 'Gradle', 'CI/CD'],
  },
  {
    title: 'Core Concepts',
    skills: [
      'OOP',
      'Data Structures & Algorithms',
      'MVC Architecture',
      'Unit Testing',
      'Multithreading',
    ],
  },
];
