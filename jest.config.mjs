export default {
    preset: '@react-native/jest-preset',
    testMatch: ['<rootDir>/tests/native/**/*.test.ts?(x)'],
    moduleNameMapper: {
        '^(\\.{1,2}/.*)\\.js$': '$1',
        '^react-photo-annotator$': '<rootDir>/src/index.ts',
        '^react-photo-annotator/react-native$': '<rootDir>/src/react-native.ts',
    },
};
