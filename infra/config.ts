import { defineConfig, staticSite, api, dynamoTable, cognitoAuth, ssm } from 'sls-ts';

const isLocal = (stage: string) => stage === 'local' || stage === 'dev';

export default defineConfig((stage) => ({
  app: 'my-app',

  env: {
    NODE_ENV: isLocal(stage) ? 'development' : 'production',
    ...(isLocal(stage) ? {} : {
      STRIPE_SECRET: ssm(`/my-app/${stage}/stripe-secret`),
    }),
  },

  auth: cognitoAuth({
    emailLogin: true,
    passwordPolicy: stage === 'prod' 
      ? { minLength: 12, requireSymbols: true }
      : { minLength: 8 },
  }),

  tables: {
    users: dynamoTable({
      pk: 'userId',
      sk: 'createdAt',
      gsi: [{ pk: 'email', name: 'EmailIndex' }],
      localSeed: './seed/users.json',
    }),
  },

  api: api({
    routes: {
      'GET /users': 'src/handlers/getUsers.handler',
      'POST /users': 'src/handlers/createUser.handler',
    },
    authorizer: 'cognito',
  }),

  sites: {
    admin: staticSite({
      path: 'apps/admin',
      buildOutput: '.dist',
      // Production gets custom domain
      ...(stage === 'prod' && {
        customDomain: 'admin.example.com',
        certificateArn: 'arn:aws:acm:us-east-1:123456789:certificate/xxx',
      }),
    }),
    web: staticSite({
      path: 'apps/web',
      buildOutput: '.dist',
      ...(stage === 'prod' && {
        customDomain: 'www.example.com',
        certificateArn: 'arn:aws:acm:us-east-1:123456789:certificate/xxx',
      }),
    }),
  },
}));
